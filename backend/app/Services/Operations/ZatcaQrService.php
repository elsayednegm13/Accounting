<?php

namespace App\Services\Operations;

class ZatcaQrService
{
    /**
     * Standard ZATCA genesis PIH (SHA-256 of "0" encoded in Base64) used for ICV = 1.
     */
    public function genesisPreviousInvoiceHash(): string
    {
        return base64_encode(hash('sha256', '0', true));
    }

    /**
     * Compute deterministic SHA-256 Base64 invoice hash for ZATCA chain chaining (PIH -> Hash).
     *
     * @param  array<string, mixed>  $canonicalPayload
     */
    public function computeInvoiceHash(array $canonicalPayload): string
    {
        ksort($canonicalPayload);
        $encoded = json_encode($canonicalPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '';

        return base64_encode(hash('sha256', $encoded, true));
    }

    /**
     * Encode the 5 mandatory ZATCA Phase 1 TLV tags into Base64 (byte-accurate UTF-8).
     */
    public function encodeTlv(
        string $sellerName,
        string $vatNumber,
        string $timestampIso,
        string $totalWithVat,
        string $vatTotal
    ): string {
        $binary = $this->packTlvField(1, $sellerName)
            .$this->packTlvField(2, $vatNumber)
            .$this->packTlvField(3, $timestampIso)
            .$this->packTlvField(4, $totalWithVat)
            .$this->packTlvField(5, $vatTotal);

        return base64_encode($binary);
    }

    /**
     * Decode a Base64 ZATCA TLV QR string back into its 5 named fields.
     *
     * @return array{seller_name: string, vat_number: string, timestamp_iso: string, total_with_vat: string, vat_total: string}
     */
    public function decodeTlv(string $base64): array
    {
        $binary = base64_decode($base64, true);
        if ($binary === false) {
            throw new \InvalidArgumentException('Invalid Base64 ZATCA TLV string.');
        }

        $tags = [];
        $len = strlen($binary);
        $offset = 0;

        while ($offset < $len) {
            $tag = ord($binary[$offset]);
            $valueLen = ord($binary[$offset + 1]);
            $offset += 2;
            $tags[$tag] = substr($binary, $offset, $valueLen);
            $offset += $valueLen;
        }

        return [
            'seller_name' => $tags[1] ?? '',
            'vat_number' => $tags[2] ?? '',
            'timestamp_iso' => $tags[3] ?? '',
            'total_with_vat' => $tags[4] ?? '',
            'vat_total' => $tags[5] ?? '',
        ];
    }

    private function packTlvField(int $tag, string $value): string
    {
        // Truncate safely at byte boundary <= 255 if exceptionally long
        $trimmed = $value;
        while (strlen($trimmed) > 255) {
            $trimmed = mb_substr($trimmed, 0, mb_strlen($trimmed, 'UTF-8') - 1, 'UTF-8');
        }

        return chr($tag).chr(strlen($trimmed)).$trimmed;
    }
}
