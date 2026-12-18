-- Separate private bucket. No customer object policies or public URLs.
insert into storage.buckets (id,name,public)
values ('mqd-studio-private','mqd-studio-private',false)
on conflict (id) do update set public=false;
-- Guard against broader object policies on other buckets.
create policy "Private studio prints stay on the server"
on storage.objects as restrictive for all to anon,authenticated
using (bucket_id <> 'mqd-studio-private')
with check (bucket_id <> 'mqd-studio-private');
