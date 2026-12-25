<?php

namespace App\Services\Operations;

use App\Core\Http\ApiResponse;
use Illuminate\Http\Exceptions\HttpResponseException;

class LineCalculationService
{
    public const SCALE = 4;

    /**
     * Exact ROUND_HALF_UP decimal rounding using bcmath (zero floating-point operations).
     */
    public function roundHalfUp(string $value, int $scale = self::SCALE): string
    {
        $trimmed = trim($value);
        if ($trimmed === '' || ! preg_match('/^-?\d+(?:\.\d+)?$/', $trimmed)) {
            throw new HttpResponseException(ApiResponse::error("Invalid decimal value [{$value}].", 422));
        }

        $isNegative = str_starts_with($trimmed, '-');
        $abs = $isNegative ? substr($trimmed, 1) : $trimmed;

        $half = '0.'.str_repeat('0', $scale).'5';
        $adjusted = bcadd($abs, $half, $scale + 2);
        $truncated = bcadd($adjusted, '0', $scale);

        if ($isNegative && bccomp($truncated, '0', $scale) > 0) {
            return '-'.$truncated;
        }

        return $truncated;
    }

    /**
     * Calculate one document line identically to `@accounting/shared`'s `calculateLineItem`.
     * Preserves invariants:
     *  1) subtotal - discount_amount === taxable_amount
     *  2) taxable_amount + tax_amount === total
     *
     * @return array{
     *   quantity: string,
     *   unit_price: string,
     *   discount_type: string,
     *   discount_value: string,
     *   tax_rate: string,
     *   tax_inclusive: bool,
     *   subtotal: string,
     *   discount_amount: string,
     *   taxable_amount: string,
     *   tax_amount: string,
     *   total: string
     * }
     */
    public function calculateLine(
        string $quantity,
        string $unitPrice,
        string $discountType = 'none',
        string $discountValue = '0',
        string $taxRate = '0',
        bool $taxInclusive = false
    ): array {
        $qty = $this->roundHalfUp($quantity, self::SCALE);
        $price = $this->roundHalfUp($unitPrice, self::SCALE);
        $rawDiscount = $this->roundHalfUp($discountValue, self::SCALE);
        $rate = $this->roundHalfUp($taxRate, self::SCALE);

        if (bccomp($qty, '0.0000', self::SCALE) <= 0) {
            throw new HttpResponseException(ApiResponse::error('Line quantity must be greater than zero.', 422));
        }
        if (bccomp($price, '0.0000', self::SCALE) < 0 || bccomp($rawDiscount, '0.0000', self::SCALE) < 0) {
            throw new HttpResponseException(ApiResponse::error('Unit price and discount must be non-negative.', 422));
        }

        $normalizedDiscountType = match ($discountType) {
            'percentage', 'percent' => 'percent',
            'fixed' => 'fixed',
            default => 'none',
        };

        $taxFactor = bcdiv($rate, '100', 8);

        if (! $taxInclusive) {
            $subtotal = $this->roundHalfUp(bcmul($qty, $price, 8), self::SCALE);

            if ($normalizedDiscountType === 'percent') {
                $clampedPct = bccomp($rawDiscount, '100.0000', self::SCALE) > 0 ? '100.0000' : $rawDiscount;
                $discountAmount = $this->roundHalfUp(bcdiv(bcmul($subtotal, $clampedPct, 8), '100', 8), self::SCALE);
            } elseif ($normalizedDiscountType === 'fixed') {
                $discountAmount = bccomp($rawDiscount, $subtotal, self::SCALE) > 0 ? $subtotal : $rawDiscount;
            } else {
                $discountAmount = '0.0000';
            }

            $taxable = bcsub($subtotal, $discountAmount, self::SCALE);
            $taxAmount = $this->roundHalfUp(bcmul($taxable, $taxFactor, 8), self::SCALE);
            $total = bcadd($taxable, $taxAmount, self::SCALE);
        } else {
            $grossInclusive = $this->roundHalfUp(bcmul($qty, $price, 8), self::SCALE);

            if ($normalizedDiscountType === 'percent') {
                $clampedPct = bccomp($rawDiscount, '100.0000', self::SCALE) > 0 ? '100.0000' : $rawDiscount;
                $inclusiveDiscount = $this->roundHalfUp(bcdiv(bcmul($grossInclusive, $clampedPct, 8), '100', 8), self::SCALE);
            } elseif ($normalizedDiscountType === 'fixed') {
                $inclusiveDiscount = bccomp($rawDiscount, $grossInclusive, self::SCALE) > 0 ? $grossInclusive : $rawDiscount;
            } else {
                $inclusiveDiscount = '0.0000';
            }

            $total = bcsub($grossInclusive, $inclusiveDiscount, self::SCALE);

            if (bccomp($taxFactor, '0.00000000', 8) > 0) {
                $divisor = bcadd('1', $taxFactor, 8);
                $subtotal = $this->roundHalfUp(bcdiv($grossInclusive, $divisor, 8), self::SCALE);
                $taxable = $this->roundHalfUp(bcdiv($total, $divisor, 8), self::SCALE);
                $discountAmount = bcsub($subtotal, $taxable, self::SCALE);
                $taxAmount = bcsub($total, $taxable, self::SCALE);
            } else {
                $subtotal = $grossInclusive;
                $discountAmount = $inclusiveDiscount;
                $taxable = $total;
                $taxAmount = '0.0000';
            }
        }

        return [
            'quantity' => $qty,
            'unit_price' => $price,
            'discount_type' => $normalizedDiscountType,
            'discount_value' => $rawDiscount,
            'tax_rate' => $rate,
            'tax_inclusive' => $taxInclusive,
            'subtotal' => $subtotal,
            'discount_amount' => $discountAmount,
            'taxable_amount' => $taxable,
            'tax_amount' => $taxAmount,
            'total' => $total,
        ];
    }
}
