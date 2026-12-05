-- =============================================================================
-- 0015 · Hardening (Phase 12): find attachment files no bill uses.
-- They appear when a photo is attached but the form is abandoned (or the
-- browser closes between upload and save). Admins clean them up from the
-- dashboard; the app deletes the files through the Storage API (Supabase does
-- not allow deleting storage.objects rows with SQL) and then the records.
-- Only files older than p_min_age are listed, so an upload that is about to
-- be saved is never touched.
-- =============================================================================

-- The dashboard storage figure counts files in use only.
create or replace view public.v_storage_stats
with (security_invoker = true)
as
select
  count(*)::int                                                 as file_count,
  count(*) filter (where a.was_compressed)::int                 as compressed_count,
  coalesce(sum(a.original_size_kb), 0)                          as original_kb,
  coalesce(sum(a.compressed_size_kb), 0)                        as stored_kb,
  coalesce(sum(a.original_size_kb - a.compressed_size_kb), 0)   as saved_kb,
  case when coalesce(sum(a.original_size_kb), 0) = 0 then 0
       else round(100 * sum(a.original_size_kb - a.compressed_size_kb) / sum(a.original_size_kb), 1)
  end                                                           as saved_pct
from public.attachments a
where exists (select 1 from public.bills b where b.attachment_id = a.id);

create function public.unused_attachment_files(p_min_age interval default interval '1 day')
returns table (storage_path text, attachment_id uuid, size_kb numeric)
language plpgsql
stable
security definer           -- reads storage.objects, which clients cannot list
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can clean up attachments.' using errcode = '42501';
  end if;

  return query
    -- Attachment records that no bill points to.
    select a.storage_path, a.id, a.compressed_size_kb
      from public.attachments a
     where a.created_at < now() - p_min_age
       and not exists (select 1 from public.bills b where b.attachment_id = a.id)
    union all
    -- Files in the bucket without any attachment record (upload succeeded, record failed).
    select o.name, null::uuid, round(coalesce((o.metadata->>'size')::numeric, 0) / 1024, 1)
      from storage.objects o
     where o.bucket_id = 'bill-attachments'
       and o.created_at < now() - p_min_age
       and not exists (select 1 from public.attachments a where a.storage_path = o.name);
end;
$$;

revoke all on function public.unused_attachment_files(interval) from public, anon;
grant execute on function public.unused_attachment_files(interval) to authenticated;
