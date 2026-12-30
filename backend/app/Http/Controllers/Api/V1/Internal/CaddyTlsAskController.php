<?php

namespace App\Http\Controllers\Api\V1\Internal;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Cache;

class CaddyTlsAskController extends Controller
{
    public const CACHE_TTL_SECONDS = 60;

    /**
     * Internal verification endpoint for Caddy On-Demand TLS (`on_demand_tls { ask ... }`).
     * Returns HTTP 200 ONLY for explicitly authorized platform domains, active/trial/readonly/suspended
     * tenant subdomains, or verified tenant custom domains; returns HTTP 404 for everything else
     * to protect ACME certificate quota.
     */
    public function __invoke(Request $request): Response
    {
        $expectedSecret = trim((string) config('services.caddy.ask_secret', ''));
        if ($expectedSecret !== '') {
            $provided = (string) ($request->header('X-Caddy-Ask-Secret') ?: $request->query('secret', ''));
            if ($provided === '' || ! hash_equals($expectedSecret, $provided)) {
                return response('Forbidden', 403, ['Content-Type' => 'text/plain; charset=UTF-8']);
            }
        }

        $rawDomain = strtolower(trim((string) $request->query('domain', '')));
        $domain = rtrim($rawDomain, '.');

        if ($domain === '' || strlen($domain) > 253 || ! $this->isValidHostname($domain)) {
            return response('Domain not allowed', 404, ['Content-Type' => 'text/plain; charset=UTF-8']);
        }

        $appBaseDomain = strtolower(trim((string) config('app.base_domain', '')));
        $tenancyBase = strtolower(trim((string) config('tenancy.base_domain', '')));
        $configuredCentral = array_values(array_filter(array_map(
            static fn (string $entry): string => strtolower(trim($entry)),
            (array) config('tenancy.central_domains', [])
        )));

        $baseDomain = ($tenancyBase !== '' && $tenancyBase !== 'localhost')
            ? $tenancyBase
            : ($appBaseDomain !== '' ? $appBaseDomain : 'localhost');

        // Always authorize the full platform suite for config('app.base_domain') (e.g. store-accura.com)
        $appPlatformDomains = ($appBaseDomain !== '' && $appBaseDomain !== 'localhost')
            ? [
                $appBaseDomain,
                "www.{$appBaseDomain}",
                "api.{$appBaseDomain}",
                "admin.{$appBaseDomain}",
                "superadmin.{$appBaseDomain}",
                "app.{$appBaseDomain}",
                "pos.{$appBaseDomain}",
                "ws.{$appBaseDomain}",
            ]
            : [];

        // Respect explicitly narrowed central_domains lists when tenancy.base_domain is overridden
        $tenancyFallbackDomains = in_array($baseDomain, $configuredCentral, true)
            ? [
                $baseDomain,
                "www.{$baseDomain}",
                "superadmin.{$baseDomain}",
                "api.{$baseDomain}",
                "ws.{$baseDomain}",
            ]
            : [
                $baseDomain,
                "www.{$baseDomain}",
                "api.{$baseDomain}",
                "admin.{$baseDomain}",
                "superadmin.{$baseDomain}",
                "app.{$baseDomain}",
                "pos.{$baseDomain}",
                "ws.{$baseDomain}",
            ];

        $centralAllowList = array_values(array_unique(array_merge(
            $configuredCentral,
            $appPlatformDomains,
            $tenancyFallbackDomains
        )));

        if (in_array($domain, $centralAllowList, true)) {
            return response('OK', 200, ['Content-Type' => 'text/plain; charset=UTF-8']);
        }

        $candidateBaseDomains = array_values(array_unique(array_filter(
            [$baseDomain, $appBaseDomain],
            static fn (string $d): bool => $d !== '' && $d !== 'localhost'
        )));

        $cacheKey = 'caddy:ask:'.implode('|', $candidateBaseDomains).":{$domain}";
        $allowed = Cache::remember($cacheKey, self::CACHE_TTL_SECONDS, function () use ($domain, $candidateBaseDomains): bool {
            // 1. Check `{slug}.{baseDomain}` single-label subdomain against authorized base domain(s)
            foreach ($candidateBaseDomains as $candidateBase) {
                $suffix = ".{$candidateBase}";
                if (! str_ends_with($domain, $suffix)) {
                    continue;
                }

                $slug = substr($domain, 0, -strlen($suffix));

                // Reject nested multi-label subdomains or malformed slugs
                if ($slug === '' || str_contains($slug, '.') || ! preg_match('/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/', $slug)) {
                    return false;
                }

                $reserved = array_map('strtolower', (array) config('tenancy.reserved_subdomains', []));
                if (in_array($slug, $reserved, true)) {
                    return false;
                }

                return Tenant::query()
                    ->where('slug', $slug)
                    ->whereIn('status', [
                        Tenant::STATUS_ACTIVE,
                        Tenant::STATUS_TRIAL,
                        Tenant::STATUS_GRACE,
                        Tenant::STATUS_READONLY,
                        Tenant::STATUS_SUSPENDED,
                    ])
                    ->exists();
            }

            // 2. Check registered custom_domain on non-deleted tenant (including suspended for billing recovery)
            return Tenant::query()
                ->whereRaw('LOWER(custom_domain) = ?', [$domain])
                ->whereIn('status', [
                    Tenant::STATUS_ACTIVE,
                    Tenant::STATUS_TRIAL,
                    Tenant::STATUS_GRACE,
                    Tenant::STATUS_READONLY,
                    Tenant::STATUS_SUSPENDED,
                ])
                ->exists();
        });

        if (! $allowed) {
            return response('Domain not found', 404, ['Content-Type' => 'text/plain; charset=UTF-8']);
        }

        return response('OK', 200, ['Content-Type' => 'text/plain; charset=UTF-8']);
    }

    private function isValidHostname(string $domain): bool
    {
        if ($domain === 'localhost') {
            return true;
        }

        return (bool) preg_match(
            '/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/',
            $domain
        );
    }
}
