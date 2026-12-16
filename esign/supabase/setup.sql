-- 線上簽核系統：資料庫設定
-- 用法：Supabase 後台 › SQL Editor › New query，整份貼上後按 Run。可以重複執行。

-- 1. 資料表 -------------------------------------------------------------
-- 每位登入者的帳號資料（密碼由 Supabase Auth 加密保存，不在這裡）
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  acct        text not null unique,              -- 登入帳號（工號）
  ukey        text not null unique,              -- 系統內部的人員代碼
  is_admin    boolean not null default false,
  must_change boolean not null default true,     -- 第一次登入要改密碼
  created_at  timestamptz not null default now()
);

-- 系統資料（人員名單、單據、通知、簽名）都存成 key/value
create table if not exists public.kv (
  k          text primary key,
  v          jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);

create sequence if not exists public.doc_seq;

-- 2. 輔助函式 -----------------------------------------------------------
create or replace function public.my_ukey() returns text
language sql stable security definer set search_path = '' as
$$ select ukey from public.profiles where id = auth.uid() $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce((select is_admin from public.profiles where id = auth.uid()), false) $$;

-- 系統是否還沒有管理員（登入頁用來顯示「建立管理員帳號」）
create or replace function public.needs_setup() returns boolean
language sql stable security definer set search_path = '' as
$$ select not exists (select 1 from public.profiles where is_admin) $$;

-- 取得新的單據流水號
create or replace function public.next_doc_id() returns bigint
language sql volatile security definer set search_path = '' as
$$ select nextval('public.doc_seq') $$;

-- 使用者改完密碼後，清掉「必須改密碼」的標記（只能改自己的）
create or replace function public.clear_must_change() returns void
language sql volatile security definer set search_path = '' as
$$ update public.profiles set must_change = false where id = auth.uid() $$;

-- 哪些資料一般同仁可以寫：單據、截圖、通知、自己的簽名、自己上次指定的主管
-- 人員名單與簽核角色（app/meta）只有管理員能改
create or replace function public.kv_can_write(key text) returns boolean
language sql stable security definer set search_path = '' as
$$ select public.is_admin()
       or (public.my_ukey() is not null and (
           key like 'forms/%' or key like 'blobs/%' or key like 'notes/%'
           or key = 'sigs/' || public.my_ukey()
           or key = 'sup/'  || public.my_ukey())) $$;

create or replace function public.kv_touch() returns trigger
language plpgsql set search_path = '' as
$$ begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;

drop trigger if exists kv_touch on public.kv;
create trigger kv_touch before insert or update on public.kv
  for each row execute function public.kv_touch();

revoke execute on function public.my_ukey(), public.is_admin(), public.next_doc_id(),
  public.clear_must_change(), public.kv_can_write(text) from public, anon;
grant execute on function public.my_ukey(), public.is_admin(), public.next_doc_id(),
  public.clear_must_change(), public.kv_can_write(text) to authenticated;
grant execute on function public.needs_setup() to anon, authenticated;

-- 3. 權限規則（RLS）：只有人員名單裡的帳號看得到資料 ---------------------------
alter table public.profiles enable row level security;
alter table public.kv enable row level security;
revoke all on public.profiles, public.kv from anon;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists kv_read on public.kv;
drop policy if exists kv_ins  on public.kv;
drop policy if exists kv_upd  on public.kv;
drop policy if exists kv_del  on public.kv;
create policy kv_read on public.kv for select to authenticated using (public.my_ukey() is not null);
create policy kv_ins  on public.kv for insert to authenticated with check (public.kv_can_write(k));
create policy kv_upd  on public.kv for update to authenticated using (public.kv_can_write(k)) with check (public.kv_can_write(k));
create policy kv_del  on public.kv for delete to authenticated using (public.kv_can_write(k));

-- 4. 附件檔案空間（不公開，登入後才能下載，單檔 20 MB） ------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = 20971520;

drop policy if exists "esign files read"   on storage.objects;
drop policy if exists "esign files upload" on storage.objects;
create policy "esign files read"   on storage.objects for select to authenticated using (bucket_id = 'files' and public.my_ukey() is not null);
create policy "esign files upload" on storage.objects for insert to authenticated with check (bucket_id = 'files' and public.my_ukey() is not null);

-- 5. 即時同步：資料一有變動，所有人的畫面自動更新 ------------------------
do $$ begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'kv') then
    alter publication supabase_realtime add table public.kv;
  end if;
end $$;
