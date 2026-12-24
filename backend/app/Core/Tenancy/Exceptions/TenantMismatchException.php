<?php

namespace App\Core\Tenancy\Exceptions;

use RuntimeException;

class TenantMismatchException extends RuntimeException
{
    public static function onWrite(string $modelClass): self
    {
        return new self("Tenant mismatch detected when persisting [{$modelClass}]. Cross-tenant writes are forbidden.");
    }
}
