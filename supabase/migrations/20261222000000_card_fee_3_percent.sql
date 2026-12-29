-- Owner decision 2026-12-29: HomeHire's card fee drops from 10% to 3% of card payments made through HomeHire
-- (marketplace and CRM alike). Still no fee on cash, Venmo, Cash App or check. Applies to card payments started
-- from now on; payments already made keep the fee they were charged.
alter table public.platform_settings alter column card_fee_bps set default 300;
update public.platform_settings set card_fee_bps = 300, updated_at = now();
