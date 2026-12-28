<?php

namespace App\Services\Reports\Builders;

use Carbon\CarbonImmutable;

trait ReportQueryHelpers
{
    /**
     * @param  \Illuminate\Database\Query\Builder|\Illuminate\Database\Eloquent\Builder<\Illuminate\Database\Eloquent\Model>  $query
     * @param  list<string>|null  $allowedBranchIds
     */
    protected function applyJournalBranchFilter(object $query, ?string $branchId, ?array $allowedBranchIds): void
    {
        if ($branchId !== null && $branchId !== '') {
            $query->whereRaw('COALESCE(jel.branch_id, je.branch_id) = ?', [$branchId]);

            return;
        }

        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                $query->whereRaw('1 = 0');

                return;
            }
            $placeholders = implode(', ', array_fill(0, count($allowedBranchIds), '?'));
            $query->whereRaw("COALESCE(jel.branch_id, je.branch_id) IN ({$placeholders})", $allowedBranchIds);
        }
    }

    /**
     * @param  \Illuminate\Database\Query\Builder|\Illuminate\Database\Eloquent\Builder<\Illuminate\Database\Eloquent\Model>  $query
     * @param  list<string>|null  $allowedBranchIds
     */
    protected function applyColumnBranchFilter(object $query, string $column, ?string $branchId, ?array $allowedBranchIds): void
    {
        if ($branchId !== null && $branchId !== '') {
            $query->where($column, $branchId);

            return;
        }

        if ($allowedBranchIds !== null) {
            if ($allowedBranchIds === []) {
                $query->whereRaw('1 = 0');

                return;
            }
            $query->whereIn($column, $allowedBranchIds);
        }
    }

    protected function scale(string $value): string
    {
        $clean = trim($value);
        if ($clean === '' || ! is_numeric($clean)) {
            return '0.0000';
        }

        return bcadd($clean, '0', 4);
    }

    /**
     * Convert inclusive YYYY-MM-DD dates into indexable [startInclusive, endExclusive) timestamp bounds.
     *
     * @return array{0: string, 1: string}
     */
    protected function timestampRangeBounds(string $fromDate, string $toDate): array
    {
        $start = CarbonImmutable::parse($fromDate)->startOfDay()->format('Y-m-d H:i:s');
        $endExclusive = CarbonImmutable::parse($toDate)->addDay()->startOfDay()->format('Y-m-d H:i:s');

        return [$start, $endExclusive];
    }
}
