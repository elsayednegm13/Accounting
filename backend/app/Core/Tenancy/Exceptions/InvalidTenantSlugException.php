<?php

namespace App\Core\Tenancy\Exceptions;

use InvalidArgumentException;

class InvalidTenantSlugException extends InvalidArgumentException
{
    public static function reserved(string $slug): self
    {
        return new self("The tenant slug [{$slug}] is reserved and cannot be used.");
    }

    public static function invalidFormat(string $slug): self
    {
        return new self("The tenant slug [{$slug}] must be 3-63 lowercase alphanumeric characters or hyphens and start/end with an alphanumeric character.");
    }
}
