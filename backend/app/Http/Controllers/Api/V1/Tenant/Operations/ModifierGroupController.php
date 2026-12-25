<?php

namespace App\Http\Controllers\Api\V1\Tenant\Operations;

use App\Core\Http\ApiResponse;
use App\Http\Controllers\Controller;
use App\Models\ItemModifier;
use App\Models\ItemModifierGroup;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ModifierGroupController extends Controller
{
    public function index(): JsonResponse
    {
        $groups = ItemModifierGroup::query()
            ->with('modifiers')
            ->orderBy('name_ar')
            ->get();

        return ApiResponse::success(['modifier_groups' => $groups], 'Modifier groups loaded.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name_ar' => ['required', 'string', 'max:160'],
            'name_en' => ['required', 'string', 'max:160'],
            'selection_type' => ['required', 'string', Rule::in(['single', 'multiple'])],
            'is_required' => ['nullable', 'boolean'],
            'min_select' => ['nullable', 'integer', 'min:0'],
            'max_select' => ['nullable', 'integer', 'min:1'],
            'is_active' => ['nullable', 'boolean'],
            'modifiers' => ['required', 'array', 'min:1'],
            'modifiers.*.name_ar' => ['required', 'string', 'max:160'],
            'modifiers.*.name_en' => ['nullable', 'string', 'max:160'],
            'modifiers.*.price_delta' => ['nullable', 'numeric', 'min:0'],
            'modifiers.*.is_default' => ['nullable', 'boolean'],
        ]);

        $group = DB::connection('pgsql')->transaction(static function () use ($validated): ItemModifierGroup {
            /** @var ItemModifierGroup $created */
            $created = ItemModifierGroup::query()->create([
                'name_ar' => trim($validated['name_ar']),
                'name_en' => trim($validated['name_en']),
                'selection_type' => $validated['selection_type'],
                'is_required' => (bool) ($validated['is_required'] ?? false),
                'min_select' => (int) ($validated['min_select'] ?? 0),
                'max_select' => $validated['max_select'] ?? null,
                'is_active' => (bool) ($validated['is_active'] ?? true),
            ]);

            foreach ($validated['modifiers'] as $mod) {
                ItemModifier::query()->create([
                    'modifier_group_id' => $created->id,
                    'name_ar' => trim($mod['name_ar']),
                    'name_en' => trim((string) ($mod['name_en'] ?? $mod['name_ar'])),
                    'price_delta' => (string) ($mod['price_delta'] ?? '0'),
                    'is_default' => (bool) ($mod['is_default'] ?? false),
                    'is_active' => true,
                ]);
            }

            return $created->load('modifiers');
        });

        return ApiResponse::success(['modifier_group' => $group], 'Modifier group created.', 201);
    }

    public function update(Request $request, ItemModifierGroup $modifierGroup): JsonResponse
    {
        $validated = $request->validate([
            'name_ar' => ['sometimes', 'string', 'max:160'],
            'name_en' => ['sometimes', 'string', 'max:160'],
            'selection_type' => ['sometimes', 'string', Rule::in(['single', 'multiple'])],
            'is_required' => ['nullable', 'boolean'],
            'min_select' => ['nullable', 'integer', 'min:0'],
            'max_select' => ['nullable', 'integer', 'min:1'],
            'is_active' => ['nullable', 'boolean'],
            'modifiers' => ['nullable', 'array', 'min:1'],
            'modifiers.*.name_ar' => ['required_with:modifiers', 'string', 'max:160'],
            'modifiers.*.name_en' => ['nullable', 'string', 'max:160'],
            'modifiers.*.price_delta' => ['nullable', 'numeric', 'min:0'],
            'modifiers.*.is_default' => ['nullable', 'boolean'],
        ]);

        DB::connection('pgsql')->transaction(static function () use ($validated, $modifierGroup): void {
            $modifierGroup->update(collect($validated)->except(['modifiers'])->all());

            if (is_array($validated['modifiers'] ?? null)) {
                $modifierGroup->modifiers()->delete();
                foreach ($validated['modifiers'] as $mod) {
                    ItemModifier::query()->create([
                        'modifier_group_id' => $modifierGroup->id,
                        'name_ar' => trim($mod['name_ar']),
                        'name_en' => trim((string) ($mod['name_en'] ?? $mod['name_ar'])),
                        'price_delta' => (string) ($mod['price_delta'] ?? '0'),
                        'is_default' => (bool) ($mod['is_default'] ?? false),
                        'is_active' => true,
                    ]);
                }
            }
        });

        return ApiResponse::success(['modifier_group' => $modifierGroup->fresh('modifiers')], 'Modifier group updated.');
    }

    public function destroy(ItemModifierGroup $modifierGroup): JsonResponse
    {
        $modifierGroup->delete();

        return ApiResponse::success(null, 'Modifier group deleted.');
    }
}
