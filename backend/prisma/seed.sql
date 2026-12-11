-- Beyond Alliance Service Desk — FICTIONAL demonstration data.
-- All people, phone numbers, addresses and emails are invented.
-- Timestamps are relative to now() so SLA/overdue examples stay realistic.
-- Demo password for every user: Demo@12345 (scrypt hash below).
-- Run on an empty, migrated database:  npx prisma db execute --file prisma/seed.sql
BEGIN;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM users) THEN
    RAISE EXCEPTION 'Database already contains data. Run "npm run db:reset" for a clean demo database.';
  END IF;
END $$;

-- ---------- SLA targets (ASSUMPTION — demonstration values) ----------
INSERT INTO sla_targets (priority, response_minutes, resolution_minutes, updated_at) VALUES
  ('URGENT', 120, 1440, now()), ('HIGH', 240, 2880, now()), ('MEDIUM', 480, 4320, now()), ('LOW', 1440, 7200, now());

-- ---------- Users ----------
INSERT INTO users (id, name, email, password_hash, role, availability, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000101', 'Ananya Rao',   'admin@ba-demo.test',         'scrypt$32768$8$1$1T0D768eZCJxTod1S9fUwg==$mn4TTG6P0UjLUJCCThUbX9gzedmwUKNj7XYuEvPlNJ2Gt2A4fStE2Xo1dRi3mHG1yuOggRrwgq2JVosWH1kimg==', 'ADMIN', NULL, now()),
  ('00000000-0000-4000-8000-000000000102', 'Rohan Mehta',  'coordinator@ba-demo.test',   'scrypt$32768$8$1$1T0D768eZCJxTod1S9fUwg==$mn4TTG6P0UjLUJCCThUbX9gzedmwUKNj7XYuEvPlNJ2Gt2A4fStE2Xo1dRi3mHG1yuOggRrwgq2JVosWH1kimg==', 'COORDINATOR', NULL, now()),
  ('00000000-0000-4000-8000-000000000103', 'Priya Nair',   'coordinator2@ba-demo.test',  'scrypt$32768$8$1$1T0D768eZCJxTod1S9fUwg==$mn4TTG6P0UjLUJCCThUbX9gzedmwUKNj7XYuEvPlNJ2Gt2A4fStE2Xo1dRi3mHG1yuOggRrwgq2JVosWH1kimg==', 'COORDINATOR', NULL, now()),
  ('00000000-0000-4000-8000-000000000111', 'Vikram Singh', 'tech.vikram@ba-demo.test',   'scrypt$32768$8$1$1T0D768eZCJxTod1S9fUwg==$mn4TTG6P0UjLUJCCThUbX9gzedmwUKNj7XYuEvPlNJ2Gt2A4fStE2Xo1dRi3mHG1yuOggRrwgq2JVosWH1kimg==', 'TECHNICIAN', 'AVAILABLE', now()),
  ('00000000-0000-4000-8000-000000000112', 'Arjun Desai',  'tech.arjun@ba-demo.test',    'scrypt$32768$8$1$1T0D768eZCJxTod1S9fUwg==$mn4TTG6P0UjLUJCCThUbX9gzedmwUKNj7XYuEvPlNJ2Gt2A4fStE2Xo1dRi3mHG1yuOggRrwgq2JVosWH1kimg==', 'TECHNICIAN', 'AVAILABLE', now()),
  ('00000000-0000-4000-8000-000000000113', 'Sameer Khan',  'tech.sameer@ba-demo.test',   'scrypt$32768$8$1$1T0D768eZCJxTod1S9fUwg==$mn4TTG6P0UjLUJCCThUbX9gzedmwUKNj7XYuEvPlNJ2Gt2A4fStE2Xo1dRi3mHG1yuOggRrwgq2JVosWH1kimg==', 'TECHNICIAN', 'ON_LEAVE', now()),
  ('00000000-0000-4000-8000-000000000114', 'Neha Joshi',   'tech.neha@ba-demo.test',     'scrypt$32768$8$1$1T0D768eZCJxTod1S9fUwg==$mn4TTG6P0UjLUJCCThUbX9gzedmwUKNj7XYuEvPlNJ2Gt2A4fStE2Xo1dRi3mHG1yuOggRrwgq2JVosWH1kimg==', 'TECHNICIAN', 'AVAILABLE', now());

-- ---------- Customers, properties, systems ----------
INSERT INTO customers (id, name, phone, alt_phone, email, notes, created_by, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000201', 'Kabir Kapoor',      '+919800000101', '+919800000111', 'kabir.kapoor@example.com', 'Prefers WhatsApp. Two homes.', '00000000-0000-4000-8000-000000000102', now() - interval '400 days', now()),
  ('00000000-0000-4000-8000-000000000202', 'Leena Fernandes',   '+919800000102', NULL, 'leena.f@example.com', NULL, '00000000-0000-4000-8000-000000000102', now() - interval '420 days', now()),
  ('00000000-0000-4000-8000-000000000203', 'Suresh Iyer',       '+919800000103', NULL, NULL, 'Call after 11 am.', '00000000-0000-4000-8000-000000000103', now() - interval '380 days', now()),
  ('00000000-0000-4000-8000-000000000204', 'Meera Malhotra',    '+919800000104', NULL, 'meera.m@example.com', NULL, '00000000-0000-4000-8000-000000000103', now() - interval '210 days', now()),
  ('00000000-0000-4000-8000-000000000205', 'Rahul Shah',        '+919800000105', NULL, NULL, NULL, '00000000-0000-4000-8000-000000000102', now() - interval '310 days', now()),
  ('00000000-0000-4000-8000-000000000206', 'Divya Reddy',       '+919800000106', NULL, 'divya.r@example.com', NULL, '00000000-0000-4000-8000-000000000102', now() - interval '100 days', now());

INSERT INTO properties (id, customer_id, label, address_line, city, postcode, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000201', 'Juhu apartment',     'Flat 1402, Sea Breeze Tower, Juhu Tara Road', 'Mumbai', '400049', now() - interval '400 days', now()),
  ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000201', 'Alibaug villa',      'Plot 7, Coastal Palms Estate, Varsoli',       'Alibaug', '402201', now() - interval '200 days', now()),
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000202', 'Bandra home',        '12 Pali Hill Lane',                           'Mumbai', '400050', now() - interval '420 days', now()),
  ('00000000-0000-4000-8000-000000000304', '00000000-0000-4000-8000-000000000203', 'Powai residence',    'B-901, Lakeview Heights, Hiranandani',         'Mumbai', '400076', now() - interval '380 days', now()),
  ('00000000-0000-4000-8000-000000000305', '00000000-0000-4000-8000-000000000204', 'Worli penthouse',    '30th floor, Skyline One, Worli Sea Face',      'Mumbai', '400018', now() - interval '210 days', now()),
  ('00000000-0000-4000-8000-000000000306', '00000000-0000-4000-8000-000000000204', 'Lonavala bungalow',  'Bungalow 3, Hillcrest Road',                  'Lonavala', '410401', now() - interval '60 days', now()),
  ('00000000-0000-4000-8000-000000000307', '00000000-0000-4000-8000-000000000205', 'Andheri flat',       '502 Green Acres, Lokhandwala',                'Mumbai', '400053', now() - interval '310 days', now()),
  ('00000000-0000-4000-8000-000000000308', '00000000-0000-4000-8000-000000000206', 'Thane home',         'Villa 18, Lake City, Ghodbunder Road',        'Thane', '400615', now() - interval '100 days', now());

INSERT INTO installed_systems (id, property_id, system_type, name, brand, model, serial_number, installed_on, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000301', 'LIGHTING_AUTOMATION', 'Whole-home lighting',        'Lumora', 'LX-Hub 3',   'LMX3-55120', current_date - 165, now() - interval '165 days', now()),
  ('00000000-0000-4000-8000-000000000402', '00000000-0000-4000-8000-000000000301', 'HOME_THEATRE',        'Media room theatre',         'Cinevo', 'AVR-9',      'CV9-88341',  current_date - 830, now() - interval '400 days', now()),
  ('00000000-0000-4000-8000-000000000403', '00000000-0000-4000-8000-000000000302', 'MOTORISED_CURTAINS',  'Living room curtains',       'Glidex', 'GX-Motor 2', NULL,         current_date - 190, now() - interval '190 days', now()),
  ('00000000-0000-4000-8000-000000000404', '00000000-0000-4000-8000-000000000303', 'AUDIO',               'Multi-room audio',           'Sonora', 'MZ-8',       'SN8-10293',  current_date - 395, now() - interval '395 days', now()),
  ('00000000-0000-4000-8000-000000000405', '00000000-0000-4000-8000-000000000303', 'LIGHTING_AUTOMATION', 'Ground floor lighting',      'Lumora', 'LX-Hub 3',   'LMX3-60221', current_date - 100, now() - interval '100 days', now()),
  ('00000000-0000-4000-8000-000000000406', '00000000-0000-4000-8000-000000000304', 'HOME_THEATRE',        'Basement cinema',            'Cinevo', 'PJ-4K',      'CVP-44120',  current_date - 740, now() - interval '380 days', now()),
  ('00000000-0000-4000-8000-000000000407', '00000000-0000-4000-8000-000000000304', 'LIGHTING_AUTOMATION', 'Residence lighting',         'Lumora', 'LX-Hub 2',   'LMX2-31002', current_date - 60,  now() - interval '60 days', now()),
  ('00000000-0000-4000-8000-000000000408', '00000000-0000-4000-8000-000000000305', 'AUDIO',               'Terrace and lounge audio',   'Sonora', 'MZ-12',      'SN12-55001', current_date - 200, now() - interval '200 days', now()),
  ('00000000-0000-4000-8000-000000000409', '00000000-0000-4000-8000-000000000306', 'MOTORISED_CURTAINS',  'Bedroom blackout curtains',  'Glidex', 'GX-Motor 3', 'GX3-70110',  current_date - 30,  now() - interval '30 days', now()),
  ('00000000-0000-4000-8000-000000000410', '00000000-0000-4000-8000-000000000307', 'LIGHTING_AUTOMATION', 'Flat lighting',              'Lumora', 'LX-Lite',    'LML-90044',  current_date - 300, now() - interval '300 days', now()),
  ('00000000-0000-4000-8000-000000000411', '00000000-0000-4000-8000-000000000308', 'HOME_THEATRE',        'Family room theatre',        'Cinevo', 'AVR-7',      'CV7-12007',  current_date - 90,  now() - interval '90 days', now()),
  ('00000000-0000-4000-8000-000000000412', '00000000-0000-4000-8000-000000000308', 'AUDIO',               'Garden speakers',            'Sonora', 'OUT-4',      NULL,         current_date - 500, now() - interval '90 days', now());

-- ---------- Warranty / AMC contracts ----------
INSERT INTO service_contracts (id, installed_system_id, contract_type, contract_ref, start_date, end_date, covers_labour, covers_parts, covers_visit, terms, created_by, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-000000000401', 'WARRANTY', 'W-LMX-55120', current_date - 165, current_date + 200, true, true, true, 'Standard installation warranty.', '00000000-0000-4000-8000-000000000102', now() - interval '165 days', now()),
  ('00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-000000000402', 'WARRANTY', 'W-CV9-88341', current_date - 830, current_date - 100, true, true, true, 'Standard installation warranty.', '00000000-0000-4000-8000-000000000102', now() - interval '400 days', now()),
  ('00000000-0000-4000-8000-000000000503', '00000000-0000-4000-8000-000000000402', 'AMC',      'AMC-2026-014', current_date - 99, current_date + 150, true, true, true, 'Comprehensive AMC, 4 preventive visits per year.', '00000000-0000-4000-8000-000000000102', now() - interval '99 days', now()),
  ('00000000-0000-4000-8000-000000000504', '00000000-0000-4000-8000-000000000404', 'WARRANTY', 'W-SN8-10293', current_date - 395, current_date - 30, true, true, true, 'Standard installation warranty.', '00000000-0000-4000-8000-000000000102', now() - interval '395 days', now()),
  ('00000000-0000-4000-8000-000000000505', '00000000-0000-4000-8000-000000000405', 'WARRANTY', 'W-LMX-60221', current_date - 100, current_date + 265, true, true, true, 'Standard installation warranty.', '00000000-0000-4000-8000-000000000102', now() - interval '100 days', now()),
  ('00000000-0000-4000-8000-000000000506', '00000000-0000-4000-8000-000000000405', 'AMC',      'AMC-2026-031', current_date - 50, current_date + 315, true, true, true, 'AMC bought early as part of a package; overlaps warranty.', '00000000-0000-4000-8000-000000000103', now() - interval '50 days', now()),
  ('00000000-0000-4000-8000-000000000507', '00000000-0000-4000-8000-000000000406', 'AMC',      'AMC-2025-077', current_date - 375, current_date - 10, true, true, true, 'Comprehensive AMC (not renewed).', '00000000-0000-4000-8000-000000000103', now() - interval '375 days', now()),
  ('00000000-0000-4000-8000-000000000508', '00000000-0000-4000-8000-000000000407', 'WARRANTY', 'W-LMX-31002', current_date - 60, current_date + 305, true, true, true, 'Standard installation warranty.', '00000000-0000-4000-8000-000000000103', now() - interval '60 days', now()),
  ('00000000-0000-4000-8000-000000000509', '00000000-0000-4000-8000-000000000408', 'AMC',      'AMC-2026-020', current_date - 200, current_date + 165, true, false, true, 'Labour and visits covered; spare parts chargeable.', '00000000-0000-4000-8000-000000000103', now() - interval '200 days', now()),
  ('00000000-0000-4000-8000-000000000510', '00000000-0000-4000-8000-000000000409', 'WARRANTY', 'W-GX3-70110', current_date - 30, current_date + 700, true, true, true, 'Extended motor warranty.', '00000000-0000-4000-8000-000000000103', now() - interval '30 days', now()),
  ('00000000-0000-4000-8000-000000000511', '00000000-0000-4000-8000-000000000410', 'AMC',      'AMC-2026-005', current_date - 300, current_date + 65, true, true, true, 'Comprehensive AMC.', '00000000-0000-4000-8000-000000000102', now() - interval '300 days', now()),
  ('00000000-0000-4000-8000-000000000512', '00000000-0000-4000-8000-000000000411', 'WARRANTY', 'W-CV7-12007', current_date - 90, current_date + 275, true, true, true, 'Standard installation warranty.', '00000000-0000-4000-8000-000000000102', now() - interval '90 days', now());

-- ---------- Complaints (one per lifecycle situation) ----------
-- Coverage snapshot dates/flags are copied from the contract after insert (see UPDATE below).
INSERT INTO complaints (id, installed_system_id, related_complaint_id, source, category, description, priority, status, hold_reason, approval_status,
  coverage_classification, coverage_contract_id, coverage_contract_type, coverage_note, coverage_evaluated_at, coverage_evaluated_by, coverage_overridden,
  current_technician_id, is_escalated, escalated_at, escalated_by, escalation_reason, reopen_count, first_responded_at, resolved_at, closed_at, cancelled_at, cancellation_reason,
  created_by, created_at, updated_at) VALUES
-- C13: closed two months ago on the Juhu lighting (history for repeat detection)
('00000000-0000-4000-8000-000000000613', '00000000-0000-4000-8000-000000000401', NULL, 'PHONE', 'CONTROL_OR_APP_ISSUE', 'Lighting app shows all scenes offline.', 'MEDIUM', 'CLOSED', NULL, 'NOT_REQUIRED',
  'UNDER_WARRANTY', '00000000-0000-4000-8000-000000000501', 'WARRANTY', 'Warranty valid.', now() - interval '62 days', '00000000-0000-4000-8000-000000000102', false,
  '00000000-0000-4000-8000-000000000112', false, NULL, NULL, NULL, 0, now() - interval '62 days' + interval '1 hour', now() - interval '61 days', now() - interval '60 days', NULL, NULL,
  '00000000-0000-4000-8000-000000000102', now() - interval '62 days', now() - interval '60 days'),
-- C15: closed 20 days ago (can still be reopened)
('00000000-0000-4000-8000-000000000615', '00000000-0000-4000-8000-000000000410', NULL, 'WHATSAPP', 'NOT_WORKING', 'Kitchen lights not responding to keypad.', 'MEDIUM', 'CLOSED', NULL, 'NOT_REQUIRED',
  'UNDER_AMC', '00000000-0000-4000-8000-000000000511', 'AMC', 'AMC valid.', now() - interval '23 days', '00000000-0000-4000-8000-000000000103', false,
  '00000000-0000-4000-8000-000000000112', false, NULL, NULL, NULL, 0, now() - interval '23 days' + interval '2 hours', now() - interval '21 days', now() - interval '20 days', NULL, NULL,
  '00000000-0000-4000-8000-000000000103', now() - interval '23 days', now() - interval '20 days'),
-- C1: new, under warranty, ready to assign
('00000000-0000-4000-8000-000000000601', '00000000-0000-4000-8000-000000000401', NULL, 'PHONE', 'NOT_WORKING', 'Living room and dining circuits will not switch on from keypads or app since this morning.', 'HIGH', 'OPEN', NULL, 'NOT_REQUIRED',
  'UNDER_WARRANTY', '00000000-0000-4000-8000-000000000501', 'WARRANTY', 'Warranty valid.', now() - interval '1 hour', '00000000-0000-4000-8000-000000000102', false,
  NULL, false, NULL, NULL, NULL, 0, NULL, NULL, NULL, NULL, NULL,
  '00000000-0000-4000-8000-000000000102', now() - interval '1 hour', now() - interval '1 hour'),
-- C2: no contract on file -> manual verification (assignment blocked)
('00000000-0000-4000-8000-000000000602', '00000000-0000-4000-8000-000000000403', NULL, 'WHATSAPP', 'MECHANICAL', 'Left curtain stops halfway and makes a grinding noise.', 'MEDIUM', 'OPEN', NULL, 'NOT_REQUIRED',
  'MANUAL_VERIFICATION', NULL, NULL, 'No warranty or AMC record exists for this system. Verify coverage manually.', now() - interval '10 hours', '00000000-0000-4000-8000-000000000103', false,
  NULL, false, NULL, NULL, NULL, 0, NULL, NULL, NULL, NULL, NULL,
  '00000000-0000-4000-8000-000000000103', now() - interval '10 hours', now() - interval '10 hours'),
-- C3: paid service, estimate pending customer decision
('00000000-0000-4000-8000-000000000603', '00000000-0000-4000-8000-000000000404', NULL, 'PHONE', 'INTERMITTENT_FAULT', 'Study zone audio cuts out every few minutes.', 'MEDIUM', 'AWAITING_APPROVAL', NULL, 'PENDING',
  'PAID_SERVICE', NULL, NULL, 'Warranty expired. Chargeable service.', now() - interval '5 hours', '00000000-0000-4000-8000-000000000102', false,
  NULL, false, NULL, NULL, NULL, 0, NULL, NULL, NULL, NULL, NULL,
  '00000000-0000-4000-8000-000000000102', now() - interval '5 hours', now() - interval '270 minutes'),
-- C4: paid service, customer rejected the estimate (awaiting revision or cancellation)
('00000000-0000-4000-8000-000000000604', '00000000-0000-4000-8000-000000000406', NULL, 'PHONE', 'AUDIO_VIDEO_QUALITY', 'Projector image is dim and has a yellow tint.', 'LOW', 'AWAITING_APPROVAL', NULL, 'REJECTED',
  'PAID_SERVICE', NULL, NULL, 'AMC expired. Chargeable service.', now() - interval '2 days', '00000000-0000-4000-8000-000000000103', false,
  NULL, false, NULL, NULL, NULL, 0, NULL, NULL, NULL, NULL, NULL,
  '00000000-0000-4000-8000-000000000103', now() - interval '2 days', now() - interval '1 day'),
-- C5: urgent, assigned but not yet accepted -> response overdue, escalated
('00000000-0000-4000-8000-000000000605', '00000000-0000-4000-8000-000000000402', NULL, 'PHONE', 'NOT_WORKING', 'No sound or picture in the media room; AVR shows protection mode.', 'URGENT', 'ASSIGNED', NULL, 'NOT_REQUIRED',
  'UNDER_AMC', '00000000-0000-4000-8000-000000000503', 'AMC', 'AMC valid. Warranty expired.', now() - interval '3 hours', '00000000-0000-4000-8000-000000000102', false,
  '00000000-0000-4000-8000-000000000111', true, now() - interval '30 minutes', '00000000-0000-4000-8000-000000000102', 'Customer hosting an event tonight; no response from technician yet.', 0, NULL, NULL, NULL, NULL, NULL,
  '00000000-0000-4000-8000-000000000102', now() - interval '3 hours', now() - interval '30 minutes'),
-- C6: first technician rejected; reassigned technician accepted
('00000000-0000-4000-8000-000000000606', '00000000-0000-4000-8000-000000000405', NULL, 'WHATSAPP', 'CONTROL_OR_APP_ISSUE', 'Evening scene triggers the wrong lights.', 'HIGH', 'ASSIGNED', NULL, 'NOT_REQUIRED',
  'UNDER_WARRANTY', '00000000-0000-4000-8000-000000000505', 'WARRANTY', 'Warranty valid. An AMC is also active; warranty applied first.', now() - interval '6 hours', '00000000-0000-4000-8000-000000000102', false,
  '00000000-0000-4000-8000-000000000112', false, NULL, NULL, NULL, 0, now() - interval '5 hours', NULL, NULL, NULL, NULL,
  '00000000-0000-4000-8000-000000000102', now() - interval '6 hours', now() - interval '5 hours'),
-- C7: in progress with a follow-up visit (multiple visits)
('00000000-0000-4000-8000-000000000607', '00000000-0000-4000-8000-000000000407', NULL, 'PHONE', 'INTERMITTENT_FAULT', 'Ground floor lights flicker and some go off randomly.', 'MEDIUM', 'IN_PROGRESS', NULL, 'NOT_REQUIRED',
  'UNDER_WARRANTY', '00000000-0000-4000-8000-000000000508', 'WARRANTY', 'Warranty valid.', now() - interval '2 days', '00000000-0000-4000-8000-000000000103', false,
  '00000000-0000-4000-8000-000000000111', false, NULL, NULL, NULL, 0, now() - interval '46 hours', NULL, NULL, NULL, NULL,
  '00000000-0000-4000-8000-000000000103', now() - interval '2 days', now() - interval '1 day'),
-- C8: AMC without parts cover; parts estimate approved; on hold awaiting parts; resolution overdue
('00000000-0000-4000-8000-000000000608', '00000000-0000-4000-8000-000000000408', NULL, 'PHONE', 'NOT_WORKING', 'Terrace speakers completely silent; lounge zone works.', 'HIGH', 'ON_HOLD', 'AWAITING_PARTS', 'APPROVED',
  'UNDER_AMC', '00000000-0000-4000-8000-000000000509', 'AMC', 'AMC valid. Spare parts not covered.', now() - interval '3 days', '00000000-0000-4000-8000-000000000103', false,
  '00000000-0000-4000-8000-000000000114', false, NULL, NULL, NULL, 0, now() - interval '70 hours', NULL, NULL, NULL, NULL,
  '00000000-0000-4000-8000-000000000103', now() - interval '3 days', now() - interval '41 hours'),
-- C9: resolved, awaiting customer confirmation (one no-response attempt)
('00000000-0000-4000-8000-000000000609', '00000000-0000-4000-8000-000000000409', NULL, 'PHONE', 'MECHANICAL', 'Bedroom curtains do not close fully.', 'MEDIUM', 'RESOLVED', NULL, 'NOT_REQUIRED',
  'UNDER_WARRANTY', '00000000-0000-4000-8000-000000000510', 'WARRANTY', 'Warranty valid.', now() - interval '3 days', '00000000-0000-4000-8000-000000000103', false,
  '00000000-0000-4000-8000-000000000112', false, NULL, NULL, NULL, 0, now() - interval '70 hours', now() - interval '1 day', NULL, NULL, NULL,
  '00000000-0000-4000-8000-000000000103', now() - interval '3 days', now() - interval '20 hours'),
-- C10: full happy path, closed after customer confirmation
('00000000-0000-4000-8000-000000000610', '00000000-0000-4000-8000-000000000410', NULL, 'WHATSAPP', 'CONNECTIVITY', 'Lighting app cannot connect after router change.', 'LOW', 'CLOSED', NULL, 'NOT_REQUIRED',
  'UNDER_AMC', '00000000-0000-4000-8000-000000000511', 'AMC', 'AMC valid.', now() - interval '9 days', '00000000-0000-4000-8000-000000000102', false,
  '00000000-0000-4000-8000-000000000111', false, NULL, NULL, NULL, 0, now() - interval '9 days' + interval '3 hours', now() - interval '6 days', now() - interval '5 days', NULL, NULL,
  '00000000-0000-4000-8000-000000000102', now() - interval '9 days', now() - interval '5 days'),
-- C11: customer rejected the resolution -> reopened, awaiting reassignment
('00000000-0000-4000-8000-000000000611', '00000000-0000-4000-8000-000000000411', NULL, 'PHONE', 'AUDIO_VIDEO_QUALITY', 'Picture drops out intermittently during films.', 'HIGH', 'REOPENED', NULL, 'NOT_REQUIRED',
  'UNDER_WARRANTY', '00000000-0000-4000-8000-000000000512', 'WARRANTY', 'Warranty valid.', now() - interval '5 days', '00000000-0000-4000-8000-000000000102', false,
  NULL, false, NULL, NULL, NULL, 1, now() - interval '5 days' + interval '2 hours', NULL, NULL, NULL, NULL,
  '00000000-0000-4000-8000-000000000102', now() - interval '5 days', now() - interval '1 day'),
-- C12: paid service declined by customer -> cancelled
('00000000-0000-4000-8000-000000000612', '00000000-0000-4000-8000-000000000412', NULL, 'PHONE', 'OTHER', 'One garden speaker sounds distorted.', 'LOW', 'CANCELLED', NULL, 'REJECTED',
  'PAID_SERVICE', NULL, NULL, 'Manually set: No contract on file; installed 2025, outside warranty.', now() - interval '6 days', '00000000-0000-4000-8000-000000000102', true,
  NULL, false, NULL, NULL, NULL, 0, NULL, NULL, NULL, now() - interval '5 days', 'Customer declined chargeable service.',
  '00000000-0000-4000-8000-000000000102', now() - interval '6 days', now() - interval '5 days');

-- C14: same customer came back; new quote approved; in progress; resolution overdue (linked to C12)
INSERT INTO complaints (id, installed_system_id, related_complaint_id, source, category, description, priority, status, approval_status,
  coverage_classification, coverage_note, coverage_evaluated_at, coverage_evaluated_by, coverage_overridden,
  current_technician_id, first_responded_at, created_by, created_at, updated_at) VALUES
('00000000-0000-4000-8000-000000000614', '00000000-0000-4000-8000-000000000412', '00000000-0000-4000-8000-000000000612', 'PHONE', 'NOT_WORKING', 'Garden speakers now completely silent; customer wants them repaired.', 'MEDIUM', 'IN_PROGRESS', 'APPROVED',
  'PAID_SERVICE', 'Manually set: No contract on file; customer confirmed out of coverage.', now() - interval '4 days', '00000000-0000-4000-8000-000000000102', true,
  '00000000-0000-4000-8000-000000000114', now() - interval '92 hours', '00000000-0000-4000-8000-000000000102', now() - interval '4 days', now() - interval '3 days');

-- Freeze the coverage snapshot from the contract (as the API does at evaluation time).
UPDATE complaints c SET coverage_start_date = k.start_date, coverage_end_date = k.end_date,
  coverage_covers_labour = k.covers_labour, coverage_covers_parts = k.covers_parts, coverage_covers_visit = k.covers_visit
FROM service_contracts k WHERE k.id = c.coverage_contract_id;

-- ---------- Assignments ----------
INSERT INTO complaint_assignments (id, complaint_id, technician_id, assigned_by, status, active_flag, assigned_at, responded_at, response_reason, ended_at, end_reason) VALUES
  ('00000000-0000-4000-8000-000000000701', '00000000-0000-4000-8000-000000000605', '00000000-0000-4000-8000-000000000111', '00000000-0000-4000-8000-000000000102', 'PENDING',  true, now() - interval '170 minutes', NULL, NULL, NULL, NULL),
  ('00000000-0000-4000-8000-000000000702', '00000000-0000-4000-8000-000000000606', '00000000-0000-4000-8000-000000000113', '00000000-0000-4000-8000-000000000102', 'REJECTED', NULL, now() - interval '350 minutes', now() - interval '330 minutes', 'On leave from tomorrow; cannot attend.', now() - interval '330 minutes', NULL),
  ('00000000-0000-4000-8000-000000000703', '00000000-0000-4000-8000-000000000606', '00000000-0000-4000-8000-000000000112', '00000000-0000-4000-8000-000000000102', 'ACCEPTED', true, now() - interval '320 minutes', now() - interval '5 hours', NULL, NULL, NULL),
  ('00000000-0000-4000-8000-000000000704', '00000000-0000-4000-8000-000000000607', '00000000-0000-4000-8000-000000000111', '00000000-0000-4000-8000-000000000103', 'ACCEPTED', true, now() - interval '47 hours', now() - interval '46 hours', NULL, NULL, NULL),
  ('00000000-0000-4000-8000-000000000705', '00000000-0000-4000-8000-000000000608', '00000000-0000-4000-8000-000000000114', '00000000-0000-4000-8000-000000000103', 'ACCEPTED', true, now() - interval '71 hours', now() - interval '70 hours', NULL, NULL, NULL),
  ('00000000-0000-4000-8000-000000000706', '00000000-0000-4000-8000-000000000609', '00000000-0000-4000-8000-000000000112', '00000000-0000-4000-8000-000000000103', 'COMPLETED', NULL, now() - interval '71 hours', now() - interval '70 hours', NULL, now() - interval '1 day', 'Marked resolved by technician'),
  ('00000000-0000-4000-8000-000000000707', '00000000-0000-4000-8000-000000000610', '00000000-0000-4000-8000-000000000111', '00000000-0000-4000-8000-000000000102', 'COMPLETED', NULL, now() - interval '9 days' + interval '2 hours', now() - interval '9 days' + interval '3 hours', NULL, now() - interval '6 days', 'Marked resolved by technician'),
  ('00000000-0000-4000-8000-000000000708', '00000000-0000-4000-8000-000000000611', '00000000-0000-4000-8000-000000000114', '00000000-0000-4000-8000-000000000102', 'COMPLETED', NULL, now() - interval '5 days' + interval '1 hour', now() - interval '5 days' + interval '2 hours', NULL, now() - interval '3 days', 'Marked resolved by technician'),
  ('00000000-0000-4000-8000-000000000709', '00000000-0000-4000-8000-000000000613', '00000000-0000-4000-8000-000000000112', '00000000-0000-4000-8000-000000000102', 'COMPLETED', NULL, now() - interval '62 days' + interval '30 minutes', now() - interval '62 days' + interval '1 hour', NULL, now() - interval '61 days', 'Marked resolved by technician'),
  ('00000000-0000-4000-8000-000000000710', '00000000-0000-4000-8000-000000000614', '00000000-0000-4000-8000-000000000114', '00000000-0000-4000-8000-000000000102', 'ACCEPTED', true, now() - interval '93 hours', now() - interval '92 hours', NULL, NULL, NULL),
  ('00000000-0000-4000-8000-000000000711', '00000000-0000-4000-8000-000000000615', '00000000-0000-4000-8000-000000000112', '00000000-0000-4000-8000-000000000103', 'COMPLETED', NULL, now() - interval '23 days' + interval '1 hour', now() - interval '23 days' + interval '2 hours', NULL, now() - interval '21 days', 'Marked resolved by technician');

-- ---------- Visits ----------
INSERT INTO service_visits (id, complaint_id, technician_id, scheduled_at, outcome, diagnosis, work_performed, parts_required, follow_up_required, follow_up_notes, completed_at, created_by, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000801', '00000000-0000-4000-8000-000000000607', '00000000-0000-4000-8000-000000000111', now() - interval '1 day', 'FOLLOW_UP_REQUIRED',
    'Two dimmer modules on the ground-floor bus intermittently drop off.', 'Reseated bus terminations and replaced one terminal block. Fault reduced but not eliminated.', NULL, true, 'Return with a spare dimmer module and bus analyser.', now() - interval '22 hours', '00000000-0000-4000-8000-000000000103', now() - interval '46 hours', now() - interval '22 hours'),
  ('00000000-0000-4000-8000-000000000802', '00000000-0000-4000-8000-000000000607', '00000000-0000-4000-8000-000000000111', now() + interval '1 day', 'SCHEDULED', NULL, NULL, NULL, false, NULL, NULL, '00000000-0000-4000-8000-000000000111', now() - interval '21 hours', now() - interval '21 hours'),
  ('00000000-0000-4000-8000-000000000803', '00000000-0000-4000-8000-000000000608', '00000000-0000-4000-8000-000000000114', now() - interval '2 days' - interval '2 hours', 'AWAITING_PARTS',
    'Amplifier power supply board failed (burnt regulator).', 'Isolated faulty amplifier; lounge zone confirmed working.', 'Amplifier power board PB-200 x1', false, NULL, now() - interval '2 days', '00000000-0000-4000-8000-000000000103', now() - interval '70 hours', now() - interval '2 days'),
  ('00000000-0000-4000-8000-000000000804', '00000000-0000-4000-8000-000000000609', '00000000-0000-4000-8000-000000000112', now() - interval '26 hours', 'RESOLVED_ON_VISIT',
    'Curtain motor limit switch misaligned.', 'Reset motor limits and recalibrated both tracks; tested 10 open/close cycles.', NULL, false, NULL, now() - interval '25 hours', '00000000-0000-4000-8000-000000000103', now() - interval '2 days', now() - interval '25 hours'),
  ('00000000-0000-4000-8000-000000000805', '00000000-0000-4000-8000-000000000610', '00000000-0000-4000-8000-000000000111', now() - interval '6 days' - interval '2 hours', 'RESOLVED_ON_VISIT',
    'Lighting processor lost its network address after the router was replaced.', 'Configured a static IP and re-paired the app on two phones.', NULL, false, NULL, now() - interval '6 days', '00000000-0000-4000-8000-000000000102', now() - interval '8 days', now() - interval '6 days'),
  ('00000000-0000-4000-8000-000000000806', '00000000-0000-4000-8000-000000000611', '00000000-0000-4000-8000-000000000114', now() - interval '3 days' - interval '2 hours', 'RESOLVED_ON_VISIT',
    'HDMI handshake failure between AVR and projector.', 'Replaced HDMI cable and updated AVR firmware.', NULL, false, NULL, now() - interval '3 days', '00000000-0000-4000-8000-000000000102', now() - interval '4 days', now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000000807', '00000000-0000-4000-8000-000000000613', '00000000-0000-4000-8000-000000000112', now() - interval '61 days' - interval '3 hours', 'RESOLVED_ON_VISIT',
    'Hub firmware update had stalled.', 'Re-flashed hub firmware and restored scenes from backup.', NULL, false, NULL, now() - interval '61 days', '00000000-0000-4000-8000-000000000102', now() - interval '62 days', now() - interval '61 days'),
  ('00000000-0000-4000-8000-000000000808', '00000000-0000-4000-8000-000000000614', '00000000-0000-4000-8000-000000000114', now() + interval '4 hours', 'SCHEDULED', NULL, NULL, NULL, false, NULL, NULL, '00000000-0000-4000-8000-000000000102', now() - interval '3 days', now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000000809', '00000000-0000-4000-8000-000000000615', '00000000-0000-4000-8000-000000000112', now() - interval '21 days' - interval '2 hours', 'RESOLVED_ON_VISIT',
    'Keypad backplate loose; bus connection intermittent.', 'Re-terminated and secured the keypad.', NULL, false, NULL, now() - interval '21 days', '00000000-0000-4000-8000-000000000103', now() - interval '22 days', now() - interval '21 days');

-- ---------- Estimates / approvals ----------
INSERT INTO service_approvals (id, complaint_id, estimated_amount, description, status, pending_flag, requested_by, requested_at, decided_at, decision_recorded_by, decision_method, customer_remarks) VALUES
  ('00000000-0000-4000-8000-000000000901', '00000000-0000-4000-8000-000000000603', 3500.00, 'Diagnostic visit and up to 1 hour labour.', 'PENDING', true, '00000000-0000-4000-8000-000000000102', now() - interval '270 minutes', NULL, NULL, NULL, NULL),
  ('00000000-0000-4000-8000-000000000902', '00000000-0000-4000-8000-000000000604', 6500.00, 'Projector lamp replacement and visit.', 'REJECTED', NULL, '00000000-0000-4000-8000-000000000103', now() - interval '47 hours', now() - interval '1 day', '00000000-0000-4000-8000-000000000103', 'PHONE', 'Customer feels the amount is high; asked for a revised quote.'),
  ('00000000-0000-4000-8000-000000000903', '00000000-0000-4000-8000-000000000608', 8200.00, 'Replacement amplifier power board (parts not covered under AMC).', 'APPROVED', NULL, '00000000-0000-4000-8000-000000000103', now() - interval '47 hours', now() - interval '43 hours', '00000000-0000-4000-8000-000000000103', 'WHATSAPP', 'Approved on WhatsApp.'),
  ('00000000-0000-4000-8000-000000000904', '00000000-0000-4000-8000-000000000612', 2500.00, 'Visit charge and diagnosis.', 'REJECTED', NULL, '00000000-0000-4000-8000-000000000102', now() - interval '6 days' + interval '1 hour', now() - interval '5 days', '00000000-0000-4000-8000-000000000102', 'PHONE', 'Customer will manage with the existing setup for now.'),
  ('00000000-0000-4000-8000-000000000905', '00000000-0000-4000-8000-000000000614', 4800.00, 'Replace speaker amplifier input card and labour.', 'APPROVED', NULL, '00000000-0000-4000-8000-000000000102', now() - interval '95 hours', now() - interval '94 hours', '00000000-0000-4000-8000-000000000102', 'PHONE', NULL);

-- ---------- Customer confirmations ----------
INSERT INTO resolution_confirmations (id, complaint_id, outcome, method, customer_feedback, recorded_by, created_at) VALUES
  ('00000000-0000-4000-8000-000000001001', '00000000-0000-4000-8000-000000000609', 'NO_RESPONSE', 'PHONE', 'Called twice, no answer. Will try WhatsApp.', '00000000-0000-4000-8000-000000000103', now() - interval '20 hours'),
  ('00000000-0000-4000-8000-000000001002', '00000000-0000-4000-8000-000000000610', 'ACCEPTED', 'PHONE', 'Working fine now. Thanks.', '00000000-0000-4000-8000-000000000102', now() - interval '5 days'),
  ('00000000-0000-4000-8000-000000001003', '00000000-0000-4000-8000-000000000611', 'REJECTED', 'PHONE', 'Picture still drops out every 20–30 minutes during films.', '00000000-0000-4000-8000-000000000102', now() - interval '1 day'),
  ('00000000-0000-4000-8000-000000001004', '00000000-0000-4000-8000-000000000613', 'ACCEPTED', 'WHATSAPP', 'All scenes back.', '00000000-0000-4000-8000-000000000102', now() - interval '60 days'),
  ('00000000-0000-4000-8000-000000001005', '00000000-0000-4000-8000-000000000615', 'ACCEPTED', 'PHONE', NULL, '00000000-0000-4000-8000-000000000103', now() - interval '20 days');

-- ---------- Status history (complete audit trail for every complaint) ----------
INSERT INTO complaint_status_history (complaint_id, from_status, to_status, changed_by, reason, created_at) VALUES
  -- C13
  ('00000000-0000-4000-8000-000000000613', NULL, 'OPEN', '00000000-0000-4000-8000-000000000102', 'Registered via PHONE', now() - interval '62 days'),
  ('00000000-0000-4000-8000-000000000613', 'OPEN', 'ASSIGNED', '00000000-0000-4000-8000-000000000102', 'Assigned to Arjun Desai', now() - interval '62 days' + interval '30 minutes'),
  ('00000000-0000-4000-8000-000000000613', 'ASSIGNED', 'IN_PROGRESS', '00000000-0000-4000-8000-000000000112', NULL, now() - interval '61 days' - interval '4 hours'),
  ('00000000-0000-4000-8000-000000000613', 'IN_PROGRESS', 'RESOLVED', '00000000-0000-4000-8000-000000000112', 'Technician marked the complaint resolved', now() - interval '61 days'),
  ('00000000-0000-4000-8000-000000000613', 'RESOLVED', 'CLOSED', '00000000-0000-4000-8000-000000000102', 'Customer confirmed the resolution', now() - interval '60 days'),
  -- C15
  ('00000000-0000-4000-8000-000000000615', NULL, 'OPEN', '00000000-0000-4000-8000-000000000103', 'Registered via WHATSAPP', now() - interval '23 days'),
  ('00000000-0000-4000-8000-000000000615', 'OPEN', 'ASSIGNED', '00000000-0000-4000-8000-000000000103', 'Assigned to Arjun Desai', now() - interval '23 days' + interval '1 hour'),
  ('00000000-0000-4000-8000-000000000615', 'ASSIGNED', 'IN_PROGRESS', '00000000-0000-4000-8000-000000000112', NULL, now() - interval '21 days' - interval '3 hours'),
  ('00000000-0000-4000-8000-000000000615', 'IN_PROGRESS', 'RESOLVED', '00000000-0000-4000-8000-000000000112', 'Technician marked the complaint resolved', now() - interval '21 days'),
  ('00000000-0000-4000-8000-000000000615', 'RESOLVED', 'CLOSED', '00000000-0000-4000-8000-000000000103', 'Customer confirmed the resolution', now() - interval '20 days'),
  -- C1, C2
  ('00000000-0000-4000-8000-000000000601', NULL, 'OPEN', '00000000-0000-4000-8000-000000000102', 'Registered via PHONE', now() - interval '1 hour'),
  ('00000000-0000-4000-8000-000000000602', NULL, 'OPEN', '00000000-0000-4000-8000-000000000103', 'Registered via WHATSAPP', now() - interval '10 hours'),
  -- C3
  ('00000000-0000-4000-8000-000000000603', NULL, 'OPEN', '00000000-0000-4000-8000-000000000102', 'Registered via PHONE', now() - interval '5 hours'),
  ('00000000-0000-4000-8000-000000000603', 'OPEN', 'AWAITING_APPROVAL', '00000000-0000-4000-8000-000000000102', NULL, now() - interval '270 minutes'),
  -- C4
  ('00000000-0000-4000-8000-000000000604', NULL, 'OPEN', '00000000-0000-4000-8000-000000000103', 'Registered via PHONE', now() - interval '2 days'),
  ('00000000-0000-4000-8000-000000000604', 'OPEN', 'AWAITING_APPROVAL', '00000000-0000-4000-8000-000000000103', NULL, now() - interval '47 hours'),
  -- C5
  ('00000000-0000-4000-8000-000000000605', NULL, 'OPEN', '00000000-0000-4000-8000-000000000102', 'Registered via PHONE', now() - interval '3 hours'),
  ('00000000-0000-4000-8000-000000000605', 'OPEN', 'ASSIGNED', '00000000-0000-4000-8000-000000000102', 'Assigned to Vikram Singh', now() - interval '170 minutes'),
  -- C6
  ('00000000-0000-4000-8000-000000000606', NULL, 'OPEN', '00000000-0000-4000-8000-000000000102', 'Registered via WHATSAPP', now() - interval '6 hours'),
  ('00000000-0000-4000-8000-000000000606', 'OPEN', 'ASSIGNED', '00000000-0000-4000-8000-000000000102', 'Assigned to Sameer Khan', now() - interval '350 minutes'),
  ('00000000-0000-4000-8000-000000000606', 'ASSIGNED', 'OPEN', '00000000-0000-4000-8000-000000000113', 'Assignment rejected: On leave from tomorrow; cannot attend.', now() - interval '330 minutes'),
  ('00000000-0000-4000-8000-000000000606', 'OPEN', 'ASSIGNED', '00000000-0000-4000-8000-000000000102', 'Assigned to Arjun Desai', now() - interval '320 minutes'),
  -- C7
  ('00000000-0000-4000-8000-000000000607', NULL, 'OPEN', '00000000-0000-4000-8000-000000000103', 'Registered via PHONE', now() - interval '2 days'),
  ('00000000-0000-4000-8000-000000000607', 'OPEN', 'ASSIGNED', '00000000-0000-4000-8000-000000000103', 'Assigned to Vikram Singh', now() - interval '47 hours'),
  ('00000000-0000-4000-8000-000000000607', 'ASSIGNED', 'IN_PROGRESS', '00000000-0000-4000-8000-000000000111', NULL, now() - interval '1 day'),
  -- C8
  ('00000000-0000-4000-8000-000000000608', NULL, 'OPEN', '00000000-0000-4000-8000-000000000103', 'Registered via PHONE', now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000000608', 'OPEN', 'ASSIGNED', '00000000-0000-4000-8000-000000000103', 'Assigned to Neha Joshi', now() - interval '71 hours'),
  ('00000000-0000-4000-8000-000000000608', 'ASSIGNED', 'IN_PROGRESS', '00000000-0000-4000-8000-000000000114', NULL, now() - interval '50 hours'),
  ('00000000-0000-4000-8000-000000000608', 'IN_PROGRESS', 'ON_HOLD', '00000000-0000-4000-8000-000000000103', 'Waiting for customer approval of an estimate', now() - interval '47 hours'),
  ('00000000-0000-4000-8000-000000000608', 'ON_HOLD', 'IN_PROGRESS', '00000000-0000-4000-8000-000000000114', NULL, now() - interval '42 hours'),
  ('00000000-0000-4000-8000-000000000608', 'IN_PROGRESS', 'ON_HOLD', '00000000-0000-4000-8000-000000000114', 'Amplifier power board ordered from distributor; ETA 5 days.', now() - interval '41 hours'),
  -- C9
  ('00000000-0000-4000-8000-000000000609', NULL, 'OPEN', '00000000-0000-4000-8000-000000000103', 'Registered via PHONE', now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000000609', 'OPEN', 'ASSIGNED', '00000000-0000-4000-8000-000000000103', 'Assigned to Arjun Desai', now() - interval '71 hours'),
  ('00000000-0000-4000-8000-000000000609', 'ASSIGNED', 'IN_PROGRESS', '00000000-0000-4000-8000-000000000112', NULL, now() - interval '26 hours'),
  ('00000000-0000-4000-8000-000000000609', 'IN_PROGRESS', 'RESOLVED', '00000000-0000-4000-8000-000000000112', 'Technician marked the complaint resolved', now() - interval '1 day'),
  -- C10
  ('00000000-0000-4000-8000-000000000610', NULL, 'OPEN', '00000000-0000-4000-8000-000000000102', 'Registered via WHATSAPP', now() - interval '9 days'),
  ('00000000-0000-4000-8000-000000000610', 'OPEN', 'ASSIGNED', '00000000-0000-4000-8000-000000000102', 'Assigned to Vikram Singh', now() - interval '9 days' + interval '2 hours'),
  ('00000000-0000-4000-8000-000000000610', 'ASSIGNED', 'IN_PROGRESS', '00000000-0000-4000-8000-000000000111', NULL, now() - interval '6 days' - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000610', 'IN_PROGRESS', 'RESOLVED', '00000000-0000-4000-8000-000000000111', 'Technician marked the complaint resolved', now() - interval '6 days'),
  ('00000000-0000-4000-8000-000000000610', 'RESOLVED', 'CLOSED', '00000000-0000-4000-8000-000000000102', 'Customer confirmed the resolution', now() - interval '5 days'),
  -- C11
  ('00000000-0000-4000-8000-000000000611', NULL, 'OPEN', '00000000-0000-4000-8000-000000000102', 'Registered via PHONE', now() - interval '5 days'),
  ('00000000-0000-4000-8000-000000000611', 'OPEN', 'ASSIGNED', '00000000-0000-4000-8000-000000000102', 'Assigned to Neha Joshi', now() - interval '5 days' + interval '1 hour'),
  ('00000000-0000-4000-8000-000000000611', 'ASSIGNED', 'IN_PROGRESS', '00000000-0000-4000-8000-000000000114', NULL, now() - interval '3 days' - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000611', 'IN_PROGRESS', 'RESOLVED', '00000000-0000-4000-8000-000000000114', 'Technician marked the complaint resolved', now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000000611', 'RESOLVED', 'REOPENED', '00000000-0000-4000-8000-000000000102', 'Customer rejected the resolution: Picture still drops out every 20–30 minutes during films.', now() - interval '1 day'),
  -- C12
  ('00000000-0000-4000-8000-000000000612', NULL, 'OPEN', '00000000-0000-4000-8000-000000000102', 'Registered via PHONE', now() - interval '6 days'),
  ('00000000-0000-4000-8000-000000000612', 'OPEN', 'AWAITING_APPROVAL', '00000000-0000-4000-8000-000000000102', NULL, now() - interval '6 days' + interval '1 hour'),
  ('00000000-0000-4000-8000-000000000612', 'AWAITING_APPROVAL', 'CANCELLED', '00000000-0000-4000-8000-000000000102', 'Customer declined chargeable service.', now() - interval '5 days'),
  -- C14
  ('00000000-0000-4000-8000-000000000614', NULL, 'OPEN', '00000000-0000-4000-8000-000000000102', 'Registered via PHONE', now() - interval '4 days'),
  ('00000000-0000-4000-8000-000000000614', 'OPEN', 'AWAITING_APPROVAL', '00000000-0000-4000-8000-000000000102', NULL, now() - interval '95 hours'),
  ('00000000-0000-4000-8000-000000000614', 'AWAITING_APPROVAL', 'OPEN', '00000000-0000-4000-8000-000000000102', 'Customer approved the estimate', now() - interval '94 hours'),
  ('00000000-0000-4000-8000-000000000614', 'OPEN', 'ASSIGNED', '00000000-0000-4000-8000-000000000102', 'Assigned to Neha Joshi', now() - interval '93 hours'),
  ('00000000-0000-4000-8000-000000000614', 'ASSIGNED', 'IN_PROGRESS', '00000000-0000-4000-8000-000000000114', NULL, now() - interval '3 days');

-- ---------- Activity log ----------
INSERT INTO activity_log (actor_id, complaint_id, entity_type, entity_id, action, details, created_at) VALUES
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000605', 'complaint', '00000000-0000-4000-8000-000000000605', 'ESCALATED', '{"reason": "Customer hosting an event tonight; no response from technician yet.", "status": "ASSIGNED"}', now() - interval '30 minutes'),
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000612', 'complaint', '00000000-0000-4000-8000-000000000612', 'COVERAGE_OVERRIDDEN', '{"from": "MANUAL_VERIFICATION", "to": "PAID_SERVICE", "reason": "No contract on file; installed 2025, outside warranty."}', now() - interval '6 days' + interval '30 minutes'),
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000614', 'complaint', '00000000-0000-4000-8000-000000000614', 'COVERAGE_OVERRIDDEN', '{"from": "MANUAL_VERIFICATION", "to": "PAID_SERVICE", "reason": "No contract on file; customer confirmed out of coverage."}', now() - interval '4 days' + interval '20 minutes');

COMMIT;
