<?php

use App\Core\Tenancy\TenantContext;
use App\Models\Plan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\TenantHub\TenantRbacService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

it('stores private tenant files safely, rejects dangerous extensions and quota overflow, and enforces cross-tenant isolation on signed URLs', function (): void {
    $context = app(TenantContext::class);
    $rbac = app(TenantRbacService::class);

    $smallStoragePlan = Plan::query()->create([
        'code' => 'storage-1mb',
        'name_ar' => 'تخزين 1 ميجا',
        'name_en' => '1MB Storage Plan',
        'price_monthly' => '99.0000',
        'price_yearly' => '990.0000',
        'quotas' => [
            'max_users' => 5,
            'max_branches' => 2,
            'max_registers' => 1,
            'max_storage_mb' => 1,
        ],
        'features' => Plan::DEFAULT_FEATURES,
    ]);

    $tenantA = Tenant::query()->create([
        'name' => 'Files Alpha',
        'slug' => 'files-alpha',
        'status' => Tenant::STATUS_ACTIVE,
        'plan_id' => $smallStoragePlan->id,
        'features' => Plan::DEFAULT_FEATURES,
    ]);
    $tenantB = Tenant::query()->create([
        'name' => 'Files Beta',
        'slug' => 'files-beta',
        'status' => Tenant::STATUS_ACTIVE,
        'plan_id' => $smallStoragePlan->id,
        'features' => Plan::DEFAULT_FEATURES,
    ]);

    $ownerA = $context->runForTenant($tenantA, static function () use ($rbac, $tenantA): User {
        $u = User::query()->create(['name' => 'Owner A', 'email' => 'a@files.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantA, $u);

        return $u;
    });

    $ownerB = $context->runForTenant($tenantB, static function () use ($rbac, $tenantB): User {
        $u = User::query()->create(['name' => 'Owner B', 'email' => 'b@files.test', 'password' => 'Password123!']);
        $rbac->provisionDefaultsForCurrentTenant($tenantB, $u);

        return $u;
    });

    $tokenA = $ownerA->createToken('a', ['guard:tenant', 'tenant:'.$tenantA->id])->plainTextToken;
    $tokenB = $ownerB->createToken('b', ['guard:tenant', 'tenant:'.$tenantB->id])->plainTextToken;

    $headersA = ['X-Tenant-Slug' => 'files-alpha', 'Authorization' => 'Bearer '.$tokenA];
    $headersB = ['X-Tenant-Slug' => 'files-beta', 'Authorization' => 'Bearer '.$tokenB];

    // 1. Upload valid PDF -> stored in local_private under tenants/{tenantA->id}/...
    $pdfBytes = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<<>>\n%%EOF";
    $validPdf = UploadedFile::fake()->createWithContent('invoice-sample.pdf', $pdfBytes);

    $uploadRes = $this->post('/api/v1/tenant/files', [
        'file' => $validPdf,
        'category' => 'document',
    ], array_merge($headersA, ['Accept' => 'application/json']))->assertCreated();

    $fileId = $uploadRes->json('data.file.id');
    $storedPath = $uploadRes->json('data.file.path');
    $signedUrl = $uploadRes->json('data.file.signed_url');

    expect($storedPath)->toStartWith("tenants/{$tenantA->id}/document/")
        ->and(Storage::disk('local_private')->exists($storedPath))->toBeTrue();

    // 2. Upload valid 1x1 PNG logo
    $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8b8AAAAASUVORK5CYII=');
    $validPng = UploadedFile::fake()->createWithContent('logo.png', $pngBytes);

    $this->post('/api/v1/tenant/files', [
        'file' => $validPng,
        'category' => 'logo',
    ], array_merge($headersA, ['Accept' => 'application/json']))->assertCreated();

    // 3. Reject dangerous extensions (.php and .exe)
    $phpFile = UploadedFile::fake()->createWithContent('shell.php', '<?php echo "pwned";');
    $this->post('/api/v1/tenant/files', [
        'file' => $phpFile,
        'category' => 'document',
    ], array_merge($headersA, ['Accept' => 'application/json']))->assertStatus(422);

    $exeFile = UploadedFile::fake()->createWithContent('payload.exe', 'MZ-fake-executable');
    $this->post('/api/v1/tenant/files', [
        'file' => $exeFile,
        'category' => 'document',
    ], array_merge($headersA, ['Accept' => 'application/json']))->assertStatus(422);

    // 4. Reject file exceeding plan max_storage_mb (1 MB)
    $oversizedPdf = UploadedFile::fake()->createWithContent('huge.pdf', "%PDF-1.4\n".str_repeat('X', 1_150_000)."\n%%EOF");
    $this->post('/api/v1/tenant/files', [
        'file' => $oversizedPdf,
        'category' => 'document',
    ], array_merge($headersA, ['Accept' => 'application/json']))->assertStatus(422);

    // 5. Tenant A downloads via signed URL -> 200 with nosniff header
    $parsedPathAndQuery = parse_url($signedUrl, PHP_URL_PATH).'?'.parse_url($signedUrl, PHP_URL_QUERY);
    $downloadRes = $this->get($parsedPathAndQuery, $headersA);
    $downloadRes->assertOk()
        ->assertHeader('X-Content-Type-Options', 'nosniff');

    // Tampered signature -> 403
    $this->get($parsedPathAndQuery.'tampered', $headersA)->assertForbidden();

    // 6. Cross-tenant isolation: Tenant B CANNOT generate signed URL nor download using Tenant A's valid signed URL
    $this->getJson("/api/v1/tenant/files/{$fileId}/signed-url", $headersB)->assertNotFound();

    $crossDownloadRes = $this->get($parsedPathAndQuery, $headersB);
    expect($crossDownloadRes->status())->toBeIn([403, 404]);
});
