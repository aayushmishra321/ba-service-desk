-- Beyond Alliance Service Complaint Management — initial schema
-- Mirrors prisma/schema.prisma. Hand-reviewed additions are marked "CUSTOM":
-- the complaint reference sequence/function and CHECK constraints, which
-- Prisma schema language cannot express.

-- CUSTOM: complaint reference generator, e.g. BA-2026-000042
CREATE SEQUENCE "complaint_reference_seq" START 1;
CREATE FUNCTION next_complaint_reference() RETURNS varchar(20)
LANGUAGE sql VOLATILE AS $$
  SELECT 'BA-' || to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYY') || '-' ||
         lpad(nextval('complaint_reference_seq')::text, 6, '0')
$$;

-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('ADMIN', 'COORDINATOR', 'TECHNICIAN');
CREATE TYPE "technician_availability" AS ENUM ('AVAILABLE', 'ON_LEAVE', 'OFF_DUTY');
CREATE TYPE "system_type" AS ENUM ('LIGHTING_AUTOMATION', 'HOME_THEATRE', 'AUDIO', 'MOTORISED_CURTAINS', 'OTHER');
CREATE TYPE "contract_type" AS ENUM ('WARRANTY', 'AMC');
CREATE TYPE "complaint_source" AS ENUM ('PHONE', 'WHATSAPP', 'OTHER');
CREATE TYPE "complaint_category" AS ENUM ('NOT_WORKING', 'INTERMITTENT_FAULT', 'CONTROL_OR_APP_ISSUE', 'CONNECTIVITY', 'AUDIO_VIDEO_QUALITY', 'MECHANICAL', 'OTHER');
CREATE TYPE "priority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');
CREATE TYPE "complaint_status" AS ENUM ('OPEN', 'AWAITING_APPROVAL', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED', 'REOPENED', 'CANCELLED');
CREATE TYPE "coverage_classification" AS ENUM ('UNDER_WARRANTY', 'UNDER_AMC', 'PAID_SERVICE', 'MANUAL_VERIFICATION');
CREATE TYPE "approval_status" AS ENUM ('NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "hold_reason" AS ENUM ('AWAITING_PARTS', 'CUSTOMER_UNAVAILABLE', 'AWAITING_APPROVAL', 'OTHER');
CREATE TYPE "assignment_status" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'REMOVED', 'COMPLETED');
CREATE TYPE "visit_outcome" AS ENUM ('SCHEDULED', 'RESOLVED_ON_VISIT', 'FOLLOW_UP_REQUIRED', 'AWAITING_PARTS', 'CANNOT_REPRODUCE', 'CUSTOMER_UNAVAILABLE', 'CANCELLED');
CREATE TYPE "estimate_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUPERSEDED');
CREATE TYPE "contact_method" AS ENUM ('PHONE', 'WHATSAPP', 'IN_PERSON');
CREATE TYPE "confirmation_outcome" AS ENUM ('ACCEPTED', 'REJECTED', 'NO_RESPONSE');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "user_role" NOT NULL,
    "availability" "technician_availability",
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "customers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(160) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "alt_phone" VARCHAR(20),
    "email" VARCHAR(254),
    "notes" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "properties" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "customer_id" UUID NOT NULL,
    "label" VARCHAR(120) NOT NULL,
    "address_line" VARCHAR(300) NOT NULL,
    "city" VARCHAR(80) NOT NULL,
    "postcode" VARCHAR(12),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "properties_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "installed_systems" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "property_id" UUID NOT NULL,
    "system_type" "system_type" NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "brand" VARCHAR(80),
    "model" VARCHAR(80),
    "serial_number" VARCHAR(80),
    "installed_on" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "installed_systems_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "service_contracts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "installed_system_id" UUID NOT NULL,
    "contract_type" "contract_type" NOT NULL,
    "contract_ref" VARCHAR(60),
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "covers_labour" BOOLEAN NOT NULL DEFAULT true,
    "covers_parts" BOOLEAN NOT NULL DEFAULT true,
    "covers_visit" BOOLEAN NOT NULL DEFAULT true,
    "terms" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "service_contracts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "complaints" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reference" VARCHAR(20) NOT NULL DEFAULT next_complaint_reference(),
    "installed_system_id" UUID NOT NULL,
    "related_complaint_id" UUID,
    "source" "complaint_source" NOT NULL,
    "category" "complaint_category" NOT NULL,
    "description" TEXT NOT NULL,
    "priority" "priority" NOT NULL,
    "status" "complaint_status" NOT NULL DEFAULT 'OPEN',
    "hold_reason" "hold_reason",
    "approval_status" "approval_status" NOT NULL DEFAULT 'NOT_REQUIRED',
    "coverage_classification" "coverage_classification" NOT NULL,
    "coverage_contract_id" UUID,
    "coverage_contract_type" "contract_type",
    "coverage_start_date" DATE,
    "coverage_end_date" DATE,
    "coverage_covers_labour" BOOLEAN,
    "coverage_covers_parts" BOOLEAN,
    "coverage_covers_visit" BOOLEAN,
    "coverage_note" TEXT,
    "coverage_evaluated_at" TIMESTAMPTZ(3) NOT NULL,
    "coverage_evaluated_by" UUID NOT NULL,
    "coverage_overridden" BOOLEAN NOT NULL DEFAULT false,
    "current_technician_id" UUID,
    "is_escalated" BOOLEAN NOT NULL DEFAULT false,
    "escalated_at" TIMESTAMPTZ(3),
    "escalated_by" UUID,
    "escalation_reason" TEXT,
    "reopen_count" INTEGER NOT NULL DEFAULT 0,
    "first_responded_at" TIMESTAMPTZ(3),
    "resolved_at" TIMESTAMPTZ(3),
    "closed_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),
    "cancellation_reason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "complaints_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "complaint_assignments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "complaint_id" UUID NOT NULL,
    "technician_id" UUID NOT NULL,
    "assigned_by" UUID NOT NULL,
    "status" "assignment_status" NOT NULL DEFAULT 'PENDING',
    "active_flag" BOOLEAN DEFAULT true,
    "assigned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMPTZ(3),
    "response_reason" TEXT,
    "ended_at" TIMESTAMPTZ(3),
    "end_reason" TEXT,
    CONSTRAINT "complaint_assignments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "service_visits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "complaint_id" UUID NOT NULL,
    "technician_id" UUID NOT NULL,
    "scheduled_at" TIMESTAMPTZ(3) NOT NULL,
    "outcome" "visit_outcome" NOT NULL DEFAULT 'SCHEDULED',
    "diagnosis" TEXT,
    "work_performed" TEXT,
    "parts_required" TEXT,
    "follow_up_required" BOOLEAN NOT NULL DEFAULT false,
    "follow_up_notes" TEXT,
    "completed_at" TIMESTAMPTZ(3),
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "service_visits_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "complaint_status_history" (
    "id" BIGSERIAL NOT NULL,
    "complaint_id" UUID NOT NULL,
    "from_status" "complaint_status",
    "to_status" "complaint_status" NOT NULL,
    "changed_by" UUID NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "complaint_status_history_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "service_approvals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "complaint_id" UUID NOT NULL,
    "estimated_amount" DECIMAL(10,2) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'INR',
    "description" TEXT NOT NULL,
    "status" "estimate_status" NOT NULL DEFAULT 'PENDING',
    "pending_flag" BOOLEAN DEFAULT true,
    "requested_by" UUID NOT NULL,
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(3),
    "decision_recorded_by" UUID,
    "decision_method" "contact_method",
    "customer_remarks" TEXT,
    CONSTRAINT "service_approvals_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "resolution_confirmations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "complaint_id" UUID NOT NULL,
    "outcome" "confirmation_outcome" NOT NULL,
    "method" "contact_method" NOT NULL,
    "customer_feedback" TEXT,
    "recorded_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "resolution_confirmations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sla_targets" (
    "priority" "priority" NOT NULL,
    "response_minutes" INTEGER NOT NULL,
    "resolution_minutes" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "sla_targets_pkey" PRIMARY KEY ("priority")
);

CREATE TABLE "activity_log" (
    "id" BIGSERIAL NOT NULL,
    "actor_id" UUID NOT NULL,
    "complaint_id" UUID,
    "entity_type" VARCHAR(40) NOT NULL,
    "entity_id" VARCHAR(40) NOT NULL,
    "action" VARCHAR(60) NOT NULL,
    "details" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "activity_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "users_role_is_active_idx" ON "users"("role", "is_active");
CREATE UNIQUE INDEX "customers_phone_key" ON "customers"("phone");
CREATE INDEX "customers_name_idx" ON "customers"("name");
CREATE INDEX "properties_customer_id_idx" ON "properties"("customer_id");
CREATE INDEX "installed_systems_property_id_idx" ON "installed_systems"("property_id");
CREATE INDEX "service_contracts_system_type_end_idx" ON "service_contracts"("installed_system_id", "contract_type", "end_date");
CREATE INDEX "service_contracts_end_date_idx" ON "service_contracts"("end_date");
CREATE UNIQUE INDEX "complaints_reference_key" ON "complaints"("reference");
CREATE INDEX "complaints_status_priority_idx" ON "complaints"("status", "priority");
CREATE INDEX "complaints_installed_system_id_created_at_idx" ON "complaints"("installed_system_id", "created_at");
CREATE INDEX "complaints_current_technician_id_status_idx" ON "complaints"("current_technician_id", "status");
CREATE INDEX "complaints_coverage_classification_idx" ON "complaints"("coverage_classification");
CREATE INDEX "complaints_created_at_idx" ON "complaints"("created_at");
CREATE INDEX "complaint_assignments_technician_id_status_idx" ON "complaint_assignments"("technician_id", "status");
CREATE UNIQUE INDEX "complaint_assignments_complaint_id_active_flag_key" ON "complaint_assignments"("complaint_id", "active_flag");
CREATE INDEX "service_visits_complaint_id_idx" ON "service_visits"("complaint_id");
CREATE INDEX "service_visits_technician_id_scheduled_at_idx" ON "service_visits"("technician_id", "scheduled_at");
CREATE INDEX "complaint_status_history_complaint_id_created_at_idx" ON "complaint_status_history"("complaint_id", "created_at");
CREATE INDEX "service_approvals_complaint_id_requested_at_idx" ON "service_approvals"("complaint_id", "requested_at");
CREATE UNIQUE INDEX "service_approvals_complaint_id_pending_flag_key" ON "service_approvals"("complaint_id", "pending_flag");
CREATE INDEX "resolution_confirmations_complaint_id_created_at_idx" ON "resolution_confirmations"("complaint_id", "created_at");
CREATE INDEX "activity_log_complaint_id_created_at_idx" ON "activity_log"("complaint_id", "created_at");
CREATE INDEX "activity_log_entity_type_entity_id_idx" ON "activity_log"("entity_type", "entity_id");

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "properties" ADD CONSTRAINT "properties_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "installed_systems" ADD CONSTRAINT "installed_systems_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_contracts" ADD CONSTRAINT "service_contracts_installed_system_id_fkey" FOREIGN KEY ("installed_system_id") REFERENCES "installed_systems"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_contracts" ADD CONSTRAINT "service_contracts_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_installed_system_id_fkey" FOREIGN KEY ("installed_system_id") REFERENCES "installed_systems"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_related_complaint_id_fkey" FOREIGN KEY ("related_complaint_id") REFERENCES "complaints"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_coverage_contract_id_fkey" FOREIGN KEY ("coverage_contract_id") REFERENCES "service_contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_coverage_evaluated_by_fkey" FOREIGN KEY ("coverage_evaluated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_current_technician_id_fkey" FOREIGN KEY ("current_technician_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_escalated_by_fkey" FOREIGN KEY ("escalated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "complaint_assignments" ADD CONSTRAINT "complaint_assignments_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaints"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "complaint_assignments" ADD CONSTRAINT "complaint_assignments_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "complaint_assignments" ADD CONSTRAINT "complaint_assignments_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_visits" ADD CONSTRAINT "service_visits_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaints"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_visits" ADD CONSTRAINT "service_visits_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_visits" ADD CONSTRAINT "service_visits_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "complaint_status_history" ADD CONSTRAINT "complaint_status_history_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaints"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "complaint_status_history" ADD CONSTRAINT "complaint_status_history_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_approvals" ADD CONSTRAINT "service_approvals_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaints"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_approvals" ADD CONSTRAINT "service_approvals_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "service_approvals" ADD CONSTRAINT "service_approvals_decision_recorded_by_fkey" FOREIGN KEY ("decision_recorded_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "resolution_confirmations" ADD CONSTRAINT "resolution_confirmations_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaints"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "resolution_confirmations" ADD CONSTRAINT "resolution_confirmations_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "activity_log" ADD CONSTRAINT "activity_log_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "activity_log" ADD CONSTRAINT "activity_log_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaints"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CUSTOM: CHECK constraints (business integrity enforced by the database)
ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase_chk" CHECK ("email" = lower("email"));
ALTER TABLE "users" ADD CONSTRAINT "users_availability_only_technicians_chk"
  CHECK (("role" = 'TECHNICIAN' AND "availability" IS NOT NULL) OR ("role" <> 'TECHNICIAN' AND "availability" IS NULL));
ALTER TABLE "customers" ADD CONSTRAINT "customers_phone_format_chk" CHECK ("phone" ~ '^\+?[0-9]{8,15}$');
ALTER TABLE "service_contracts" ADD CONSTRAINT "service_contracts_dates_chk" CHECK ("end_date" >= "start_date");
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_version_positive_chk" CHECK ("version" >= 1);
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_reopen_count_chk" CHECK ("reopen_count" >= 0);
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_not_self_related_chk" CHECK ("related_complaint_id" IS NULL OR "related_complaint_id" <> "id");
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_hold_reason_chk"
  CHECK (("status" = 'ON_HOLD') = ("hold_reason" IS NOT NULL));
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_closed_at_chk" CHECK (("status" = 'CLOSED') = ("closed_at" IS NOT NULL));
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_cancelled_chk"
  CHECK (("status" = 'CANCELLED') = ("cancelled_at" IS NOT NULL AND "cancellation_reason" IS NOT NULL));
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_coverage_snapshot_chk"
  CHECK ("coverage_classification" NOT IN ('UNDER_WARRANTY', 'UNDER_AMC') OR "coverage_contract_type" IS NOT NULL);
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_technician_required_chk"
  CHECK ("status" NOT IN ('ASSIGNED', 'IN_PROGRESS') OR "current_technician_id" IS NOT NULL);
ALTER TABLE "complaint_assignments" ADD CONSTRAINT "complaint_assignments_active_flag_chk" CHECK ("active_flag" IS NULL OR "active_flag" = true);
ALTER TABLE "complaint_assignments" ADD CONSTRAINT "complaint_assignments_active_status_chk"
  CHECK (("active_flag" IS TRUE) = ("status" IN ('PENDING', 'ACCEPTED')));
ALTER TABLE "complaint_assignments" ADD CONSTRAINT "complaint_assignments_reject_reason_chk"
  CHECK ("status" <> 'REJECTED' OR "response_reason" IS NOT NULL);
ALTER TABLE "service_approvals" ADD CONSTRAINT "service_approvals_amount_chk" CHECK ("estimated_amount" >= 0);
ALTER TABLE "service_approvals" ADD CONSTRAINT "service_approvals_pending_flag_chk"
  CHECK (("pending_flag" IS TRUE) = ("status" = 'PENDING'));
ALTER TABLE "service_approvals" ADD CONSTRAINT "service_approvals_decision_chk"
  CHECK ("status" NOT IN ('APPROVED', 'REJECTED') OR ("decided_at" IS NOT NULL AND "decision_recorded_by" IS NOT NULL AND "decision_method" IS NOT NULL));
ALTER TABLE "sla_targets" ADD CONSTRAINT "sla_targets_positive_chk"
  CHECK ("response_minutes" > 0 AND "resolution_minutes" >= "response_minutes");
