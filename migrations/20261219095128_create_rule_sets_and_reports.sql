-- create rule sets and reports
--
-- Two tables for the acceptance desk, both private to the manager who owns the row:
--   rule_sets : the refund rules a manager checks a vendor's code against
--   reports   : one acceptance run: verdict, issue list, money at stake
-- Each table gets its grant, row level security and one policy per operation
-- in this same file, so "only my own rows" is enforced by the database, not by the page.

create table public.rule_sets (
  id                        bigint generated always as identity primary key,
  owner_id                  text not null default auth.uid()
                              references auth."user"(id) on delete cascade,
  name                      text not null,
  -- R1: day 0..full_refund_days = full refund; up to last_refund_day = fee on goods; later = nothing
  full_refund_days          integer not null default 7,
  last_refund_day           integer not null default 30,
  fee_rate                  numeric(5, 4) not null default 0.1000,
  -- R3: shipping comes back only when the whole order is returned
  shipping_whole_order_only boolean not null default true,
  -- R5: how the final cent is rounded
  rounding                  text not null default 'half-up',
  created_at                timestamptz not null default now(),
  constraint rule_sets_name_not_blank check (length(trim(name)) > 0),
  constraint rule_sets_days_in_order check (full_refund_days >= 0 and last_refund_day >= full_refund_days),
  constraint rule_sets_fee_rate_range check (fee_rate >= 0 and fee_rate <= 1),
  constraint rule_sets_rounding_known check (rounding in ('half-up', 'half-even', 'down'))
);

create index rule_sets_owner_id_idx on public.rule_sets (owner_id);

alter table public.rule_sets enable row level security;

create policy "rule_sets_select_own" on public.rule_sets for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "rule_sets_insert_own" on public.rule_sets for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "rule_sets_update_own" on public.rule_sets for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "rule_sets_delete_own" on public.rule_sets for delete
  to authenticated using ((select auth.uid()) = owner_id);

-- The Data API reaches a table only after a grant; RLS then filters the rows.
grant select, insert, update, delete on public.rule_sets to authenticated;


create table public.reports (
  id                bigint generated always as identity primary key,
  owner_id          text not null default auth.uid()
                      references auth."user"(id) on delete cascade,
  rule_set_id       bigint references public.rule_sets(id) on delete set null,
  verdict           text not null,
  rules_passed      integer not null,
  rules_total       integer not null,
  -- The issue list exactly as the page computed it (rule, step, money over/under, orders hit).
  issues            jsonb not null default '[]'::jsonb,
  total_money_wrong numeric(12, 2) not null default 0,
  created_at        timestamptz not null default now(),
  constraint reports_verdict_known check (verdict in ('pass', 'fail')),
  constraint reports_counts_in_range check (rules_total >= 0 and rules_passed between 0 and rules_total),
  constraint reports_money_not_negative check (total_money_wrong >= 0),
  constraint reports_issues_is_array check (jsonb_typeof(issues) = 'array')
);

create index reports_owner_id_idx on public.reports (owner_id);
create index reports_rule_set_id_idx on public.reports (rule_set_id);

alter table public.reports enable row level security;

create policy "reports_select_own" on public.reports for select
  to authenticated using ((select auth.uid()) = owner_id);
-- A report may only point at a rule set the same manager owns.
create policy "reports_insert_own" on public.reports for insert
  to authenticated with check (
    (select auth.uid()) = owner_id
    and (rule_set_id is null
         or exists (select 1 from public.rule_sets r
                    where r.id = rule_set_id and r.owner_id = (select auth.uid())))
  );
create policy "reports_delete_own" on public.reports for delete
  to authenticated using ((select auth.uid()) = owner_id);

-- A report is a record of what was checked: it can be read and deleted, not edited.
grant select, insert, delete on public.reports to authenticated;
