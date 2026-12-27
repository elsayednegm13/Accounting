<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

/**
 * Uniform backward-compatible server pagination helper across Tenant & Super Admin list endpoints.
 * Caps `per_page` at 100 and returns standardized `meta` alongside existing collection keys.
 */
final class ApiPaginator
{
    public const MAX_PER_PAGE = 100;

    /**
     * @template TModel of \Illuminate\Database\Eloquent\Model
     *
     * @param  Builder<TModel>  $query
     * @return array{
     *     items: \Illuminate\Support\Collection<int, TModel>,
     *     meta: array{
     *         current_page: int,
     *         last_page: int,
     *         per_page: int,
     *         total: int,
     *         from: int|null,
     *         to: int|null
     *     }
     * }
     */
    public static function paginate(
        Builder $query,
        Request $request,
        int $defaultWhenUnpaged = 100,
        int $defaultWhenPaged = 15,
        int $maxPerPage = self::MAX_PER_PAGE
    ): array {
        $hasPaginationParams = $request->filled('page') || $request->filled('per_page');
        $rawPerPage = $request->filled('per_page')
            ? (int) $request->query('per_page')
            : ($hasPaginationParams ? $defaultWhenPaged : $defaultWhenUnpaged);

        $perPage = max(1, min($maxPerPage, $rawPerPage));
        $page = max(1, (int) $request->query('page', 1));

        $paginator = $query->paginate($perPage, ['*'], 'page', $page);

        return [
            'items' => $paginator->getCollection(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
            ],
        ];
    }
}
