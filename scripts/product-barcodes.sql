alter table public.products add column if not exists barcode text;

create unique index if not exists products_barcode_unique_idx
  on public.products (upper(btrim(barcode)))
  where barcode is not null and btrim(barcode) <> '';
