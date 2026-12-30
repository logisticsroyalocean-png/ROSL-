-- OPTIONAL: sample clients, shipments and invoices so the portal isn't empty while
-- you try it. Run after first-admin.sql. Delete later with the block at the bottom.
do $$
declare me uuid := (select id from public.profiles where role = 'admin' order by created_at limit 1);
begin
  if me is null then raise exception 'Run first-admin.sql first'; end if;

  insert into public.clients (id, company, status, manager, terms) values
    ('5732', 'Al-Noor Textiles', 'Active', me, '50% advance · balance on arrival'),
    ('5733', 'Sindh Rice Co.',   'Active', me, '50% advance · balance on arrival'),
    ('5734', 'Hamza Apparel',    'Active', me, '100% before release')
  on conflict (id) do nothing;

  insert into public.shipments (id, booking, client_id, dir, mode, type, qty, pol, pod, etd, eta, stage, vessel, container, owner, docs, pending) values
    ('demo-s1', '2482', '5732', 'IMPORT', 'FCL by Sea', '40ft High Cube', 10, 'PKBQM', 'AEJEA', current_date - 9, current_date + 3, 3, 'MSC ANNA · Voy 451W', 'MSCU 7781240', me, '{Booking Confirmation,B/L Draft,OBL Scan}', '{Submit Packing List}'),
    ('demo-s2', '2491', '5732', 'EXPORT', 'FCL by Sea', '40ft High Cube', 4, 'PKKHI', 'GBFXT', current_date - 4, current_date + 17, 3, 'MAERSK KENSINGTON · 249W', 'MRKU 2210438', me, '{Booking Confirmation,B/L Draft}', '{}'),
    ('demo-s3', '2455', '5732', 'IMPORT', 'FCL by Sea', '40ft High Cube', 10, 'PKBQM', 'AEJEA', current_date - 60, current_date - 38, 6, 'MSC ANNA · Voy 443W', 'MSCU 7710022', me, '{Booking Confirmation,B/L Draft,OBL Scan}', '{}'),
    ('demo-s4', '2488', '5733', 'EXPORT', 'FCL by Sea', '20ft Standard', 2, 'PKBQM', 'KEMBA', current_date - 6, current_date + 5, 4, 'ONE HARMONY · 031W', 'ONEU 1188234', me, '{Booking Confirmation,B/L Draft}', '{Upload signed Certificate of Origin}'),
    ('demo-s5', '2493', '5734', 'EXPORT', 'LCL by Sea', '12 CBM', 1, 'PKKHI', 'GBFXT', current_date - 1, current_date + 24, 2, 'HMM OSLO · 012W', 'HMMU 4401227', me, '{Booking Confirmation}', '{}')
  on conflict (id) do nothing;

  insert into public.shipment_costs (shipment_id, sell, buy) values
    ('demo-s1', 18400, 16900), ('demo-s2', 9200, 8100), ('demo-s3', 18100, 16500), ('demo-s4', 7600, 6480), ('demo-s5', 3470, 3060)
  on conflict do nothing;

  insert into public.invoices (id, client_id, shipment_id, amount, paid, due, issued) values
    ('INV-1142', '5732', 'demo-s1', 18400, 9200, current_date + 9, current_date - 10),
    ('INV-1146', '5732', 'demo-s2', 9200, 4600, current_date + 20, current_date - 5),
    ('INV-1121', '5732', 'demo-s3', 18100, 18100, current_date - 30, current_date - 58),
    ('INV-1140', '5733', 'demo-s4', 7600, 3800, current_date + 6, current_date - 8),
    ('INV-1138', '5734', 'demo-s5', 3470, 0, current_date - 9, current_date - 20)
  on conflict (id) do nothing;

  insert into public.payables (id, agent, shipment_id, amount, due, status) values
    ('AP-311', 'Gulf Star Shipping (Dubai)', 'demo-s1', 4200, current_date + 4, 'Awaiting approval'),
    ('AP-309', 'Seaway Freight (Mombasa)', 'demo-s4', 2950, current_date + 7, 'Scheduled')
  on conflict (id) do nothing;

  insert into public.approvals (id, ref, title, detail) values
    ('demo-a1', 'AP-311', 'Agent payment $4,200 — Gulf Star Shipping', 'Booking #2482 · release before arrival')
  on conflict (id) do nothing;
end $$;

-- To remove the sample data later, run:
-- delete from public.invoices where id in ('INV-1142','INV-1146','INV-1121','INV-1140','INV-1138');
-- delete from public.payables where id in ('AP-311','AP-309');
-- delete from public.approvals where id = 'demo-a1';
-- delete from public.shipments where id like 'demo-%';
-- delete from public.clients where id in ('5732','5733','5734');
