<?php

namespace App\Core\Tenancy\Exceptions;

use RuntimeException;

class MissingTenantContextException extends RuntimeException
{
    public static function forModel(string $modelClass): self
    {
        return new self("Cannot create tenant-scoped model [{$modelClass}] without an active TenantContext.");
    }
}
