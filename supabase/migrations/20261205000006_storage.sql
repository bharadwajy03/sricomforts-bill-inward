-- =============================================================================
-- 0006 · Storage bucket `bill-attachments` and its policies
-- See PLAN.md §1.8–1.9. Files are compressed in the browser by
-- lib/compressFile.ts before upload; the bucket is the hard backstop.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'bill-attachments',
  'bill-attachments',
  false,                                   -- private: viewed via signed URLs
  1048576,                                 -- 1 MB hard cap
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Read: any active portal user (the app issues short-lived signed URLs).
create policy "bill-attachments: read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'bill-attachments'
    and (select public.is_active_user())
  );

-- Upload: active users, only into {yyyy}/{mm}/{uuid}.jpg|pdf
create policy "bill-attachments: upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'bill-attachments'
    and (select public.is_active_user())
    and name ~ '^[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(jpg|pdf)$'
  );

-- No update policy: files are immutable (replace = upload new + relink).

-- Delete: admins, or the uploader while no bill references the file
-- (cleanup after a failed save).
create policy "bill-attachments: delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'bill-attachments'
    and (
      (select public.is_admin())
      or (
        (select public.is_active_user())
        and owner_id = (select auth.uid())::text
        and not exists (
          select 1
            from public.attachments a
            join public.bills b on b.attachment_id = a.id
           where a.storage_path = storage.objects.name
        )
      )
    )
  );
