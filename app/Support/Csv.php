<?php

namespace App\Support;

/**
 * Reading and writing the CSV files used by admin imports. Accepts files saved by
 * Excel and Google Sheets: comma, semicolon or tab separated, with or without a BOM,
 * UTF-8 or Windows-1252.
 */
class Csv
{
    /**
     * Rows of the file keyed by their line number in the spreadsheet (the header is line 1),
     * each as [header => value]. Headers are lowercased with spaces turned into underscores.
     * Empty rows are left out.
     *
     * @return array{headers: list<string>, rows: array<int, array<string, string>>}
     */
    public static function read(string $path): array
    {
        $contents = (string) file_get_contents($path);
        $contents = preg_replace('/^\xEF\xBB\xBF/', '', $contents);

        if (! mb_check_encoding($contents, 'UTF-8')) {
            $contents = mb_convert_encoding($contents, 'UTF-8', 'Windows-1252');
        }

        $handle = fopen('php://temp', 'r+');
        fwrite($handle, $contents);
        rewind($handle);

        $delimiter = static::delimiter(strtok($contents, "\r\n") ?: '');
        $headers = [];
        $rows = [];
        $line = 0;

        while (($cells = fgetcsv($handle, null, $delimiter, '"', '')) !== false) {
            $line++;
            $cells = array_map(fn ($cell) => trim((string) $cell), $cells);

            if ($line === 1) {
                $headers = array_map(fn ($header) => str($header)->lower()->replaceMatches('/[\s\-]+/', '_')->toString(), $cells);

                continue;
            }

            if (implode('', $cells) === '') {
                continue;
            }

            $cells = array_pad(array_slice($cells, 0, count($headers)), count($headers), '');
            $rows[$line] = array_combine($headers, $cells);
        }

        fclose($handle);

        return ['headers' => array_values(array_filter($headers, 'strlen')), 'rows' => $rows];
    }

    /**
     * A CSV file with a header row.
     *
     * @param  list<string>  $headers
     * @param  list<array<string, scalar|null>>  $rows
     */
    public static function write(array $headers, array $rows): string
    {
        $handle = fopen('php://temp', 'r+');
        fputcsv($handle, $headers, ',', '"', '');

        foreach ($rows as $row) {
            fputcsv($handle, array_map(fn ($header) => $row[$header] ?? '', $headers), ',', '"', '');
        }

        rewind($handle);
        $csv = stream_get_contents($handle);
        fclose($handle);

        return $csv;
    }

    /** The separator used most in the header row. */
    protected static function delimiter(string $header): string
    {
        $counts = array_map(fn ($delimiter) => substr_count($header, $delimiter), [',' => ',', ';' => ';', "\t" => "\t"]);
        arsort($counts);

        return max($counts) > 0 ? array_key_first($counts) : ',';
    }
}
