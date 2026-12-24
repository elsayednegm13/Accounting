<?php

namespace App\Core\Tenancy\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

class ValidTenantSlug implements ValidationRule
{
    public const REGEX = '/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/';

    public static function isReserved(string $slug): bool
    {
        $normalized = strtolower(trim($slug));
        $reserved = array_map(
            static fn (string $item): string => strtolower(trim($item)),
            (array) config('tenancy.reserved_subdomains', [])
        );

        return in_array($normalized, $reserved, true);
    }

    public static function isValidFormat(string $slug): bool
    {
        return preg_match(self::REGEX, $slug) === 1;
    }

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value)) {
            $fail('The :attribute must be a valid tenant slug string.');

            return;
        }

        if (! self::isValidFormat($value)) {
            $fail('The :attribute must be 3-63 lowercase letters, numbers, or hyphens, starting and ending with a letter or number.');

            return;
        }

        if (self::isReserved($value)) {
            $fail('The selected :attribute is reserved and cannot be used.');
        }
    }
}
