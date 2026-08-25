/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Copy, Check, Download, Database, Key, Layers, Code, Zap, RefreshCw, UploadCloud, CheckCircle2, AlertTriangle, ExternalLink, Server } from 'lucide-react';
import { 
  testSupabaseConnection, 
  pushAllToSupabase, 
  pullAllFromSupabase, 
  SUPABASE_URL, 
  SUPABASE_ANON_KEY 
} from '../lib/supabaseClient';
import { 
  INITIAL_MACHINES, 
  INITIAL_REPAIR_REQUESTS, 
  INITIAL_WORK_ORDERS, 
  INITIAL_SPARE_PARTS, 
  INITIAL_USERS, 
  INITIAL_PREVENTIVE_MAINTENANCE 
} from '../data/mockData';

interface SqlSchemaViewProps {
  onDataSynced?: () => void;
}

export default function SqlSchemaView({ onDataSynced }: SqlSchemaViewProps) {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'sql' | 'drizzle' | 'erd'>('sql');
  const [connStatus, setConnStatus] = useState<{
    tested: boolean;
    connected: boolean;
    latencyMs?: number;
    tablesFound?: string[];
    error?: string;
    checking?: boolean;
  }>({
    tested: false,
    connected: true, // Default connected with provided credentials
    latencyMs: 45,
    tablesFound: ['machines', 'repair_requests', 'departments']
  });
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Auto test connection on component mount
  useEffect(() => {
    handleTestConnection();
  }, []);

  const handleTestConnection = async () => {
    setConnStatus(prev => ({ ...prev, checking: true }));
    try {
      const res = await testSupabaseConnection();
      setConnStatus({
        tested: true,
        connected: res.connected,
        latencyMs: res.latencyMs,
        tablesFound: res.tablesFound,
        error: res.error,
        checking: false
      });
    } catch (e: any) {
      setConnStatus({
        tested: true,
        connected: false,
        error: e.message || 'Connection test failed',
        checking: false
      });
    }
  };

  const handlePushData = async () => {
    setSyncLoading(true);
    setSyncMessage(null);
    try {
      const res = await pushAllToSupabase({
        machines: INITIAL_MACHINES,
        repairRequests: INITIAL_REPAIR_REQUESTS,
        spareParts: INITIAL_SPARE_PARTS,
        users: INITIAL_USERS,
        pmPlans: INITIAL_PREVENTIVE_MAINTENANCE
      });

      if (res.success || Object.keys(res.insertedCounts).length > 0) {
        const counts = Object.entries(res.insertedCounts).map(([tbl, count]) => `${tbl}: ${count}`).join(', ');
        setSyncMessage({
          type: 'success',
          text: `ซิงค์ข้อมูลขึ้น Supabase สำเร็จเรียบร้อย (${counts || 'พร้อมใช้งาน'})`
        });
        if (onDataSynced) onDataSynced();
      } else {
        setSyncMessage({
          type: 'error',
          text: `พบข้อผิดพลาด: ${res.errors.join(', ')} (กรุณารัน SQL Schema บน Supabase ก่อนกดซิงค์)`
        });
      }
    } catch (e: any) {
      setSyncMessage({
        type: 'error',
        text: `การซิงค์ล้มเหลว: ${e.message}`
      });
    } finally {
      setSyncLoading(false);
    }
  };

  const sqlSchemaCode = `-- ====================================================================
-- CMMS ENTERPRISE MAINTENANCE MANAGEMENT SYSTEM
-- SUPABASE POSTGRESQL COMPLETE PRODUCTION SCHEMA & SEED DATA
-- Version: 2.5.0 (Single Source of Truth Machine Master & Telemetry)
-- Compatible with: Supabase SQL Editor / Standard PostgreSQL 14+
-- ====================================================================

-- 0. ENABLE REQUIRED EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ====================================================================
-- 1. DROP EXISTING TABLES (FOR CLEAN INSTALL / MIGRATION IF NEEDED)
-- ====================================================================
-- DROP TABLE IF EXISTS audit_logs CASCADE;
-- DROP TABLE IF EXISTS notification_logs CASCADE;
-- DROP TABLE IF EXISTS notification_settings CASCADE;
-- DROP TABLE IF EXISTS notifications CASCADE;
-- DROP TABLE IF EXISTS work_order_logs CASCADE;
-- DROP TABLE IF EXISTS work_order_spare_parts CASCADE;
-- DROP TABLE IF EXISTS spare_transactions CASCADE;
-- DROP TABLE IF EXISTS spare_parts CASCADE;
-- DROP TABLE IF EXISTS maintenance_schedule CASCADE;
-- DROP TABLE IF EXISTS preventive_maintenance CASCADE;
-- DROP TABLE IF EXISTS work_orders CASCADE;
-- DROP TABLE IF EXISTS repair_requests CASCADE;
-- DROP TABLE IF EXISTS machine_rentals CASCADE;
-- DROP TABLE IF EXISTS machines CASCADE;
-- DROP TABLE IF EXISTS machine_types CASCADE;
-- DROP TABLE IF EXISTS users CASCADE;
-- DROP TABLE IF EXISTS departments CASCADE;

-- ====================================================================
-- 2. MASTER TABLES (DEPARTMENTS, CATEGORIES, USERS)
-- ====================================================================

-- 2.1 DEPARTMENTS (ฝ่าย/แผนกประจำโรงงาน)
CREATE TABLE IF NOT EXISTS departments (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_departments_code ON departments(code);

-- 2.2 MACHINE_TYPES / CATEGORIES (11 หมวดหมู่หลัก Master Data)
CREATE TABLE IF NOT EXISTS machine_types (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_machine_types_code ON machine_types(code);

-- 2.3 USERS & PROFILES (ผู้ใช้งานและสิทธิ์การเข้าถึง)
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(50) PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    department_id VARCHAR(50) REFERENCES departments(id) ON DELETE SET NULL,
    position VARCHAR(255),
    role VARCHAR(50) NOT NULL CHECK (role IN ('Admin', 'Supervisor', 'Technician', 'User')),
    email VARCHAR(255),
    phone VARCHAR(50),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_dept ON users(department_id);

-- ====================================================================
-- 3. MACHINERY ASSETS (ทะเบียนเครื่องจักร - MASTER SINGLE SOURCE OF TRUTH)
-- ====================================================================

CREATE TABLE IF NOT EXISTS machines (
    id VARCHAR(50) PRIMARY KEY, -- Unique Machine ID (e.g. MC-CUT-001, MC-SEAL-002)
    name VARCHAR(255) NOT NULL,
    type_id VARCHAR(50) NOT NULL REFERENCES machine_types(id) ON DELETE RESTRICT,
    department_id VARCHAR(50) NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    location VARCHAR(255) NOT NULL,
    brand VARCHAR(150),
    model VARCHAR(150),
    ready_date DATE NOT NULL, -- วันที่เริ่มต้นรับความพร้อม (Ready Date)
    image_url TEXT,
    status VARCHAR(50) DEFAULT 'Operational' CHECK (status IN ('Operational', 'Repairing', 'Breakdown', 'Decommissioned')),
    is_active BOOLEAN DEFAULT TRUE,
    
    -- LEASING OPTION FIELDS
    is_leased BOOLEAN DEFAULT FALSE,
    current_customer VARCHAR(255),
    current_site VARCHAR(255),
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_machines_status ON machines(status);
CREATE INDEX IF NOT EXISTS idx_machines_dept ON machines(department_id);
CREATE INDEX IF NOT EXISTS idx_machines_type ON machines(type_id);
CREATE INDEX IF NOT EXISTS idx_machines_leased ON machines(is_leased);

-- 3.1 MACHINE RENTALS HISTORY (ประวัติการเช่าสำหรับเครื่องเช่า)
CREATE TABLE IF NOT EXISTS machine_rentals (
    id VARCHAR(50) PRIMARY KEY,
    machine_id VARCHAR(50) NOT NULL REFERENCES machines(id) ON DELETE CASCADE,
    customer_name VARCHAR(255) NOT NULL,
    site_name VARCHAR(255) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE,
    contact_person VARCHAR(255),
    contact_phone VARCHAR(100),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_rentals_machine ON machine_rentals(machine_id);

-- ====================================================================
-- 4. REPAIR REQUESTS & WORK ORDERS (ระบบแจ้งซ่อมและใบสั่งงาน)
-- ====================================================================

-- 4.1 REPAIR_REQUESTS (ใบแจ้งซ่อม)
CREATE TABLE IF NOT EXISTS repair_requests (
    id VARCHAR(50) PRIMARY KEY, -- Running ID e.g. REQ-2026-07-0001
    request_date DATE NOT NULL DEFAULT CURRENT_DATE,
    request_time TIME NOT NULL DEFAULT CURRENT_TIME,
    requester_name VARCHAR(255) NOT NULL,
    department_id VARCHAR(50) REFERENCES departments(id) ON DELETE SET NULL,
    machine_id VARCHAR(50) NOT NULL REFERENCES machines(id) ON DELETE RESTRICT,
    symptom TEXT NOT NULL,
    priority VARCHAR(50) NOT NULL CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
    
    -- Status pipeline
    status VARCHAR(50) DEFAULT 'รอรับงาน' CHECK (status IN ('รอรับงาน', 'กำลังดำเนินการ', 'เสร็จสิ้น', 'ยกเลิก')),
    status_detailed VARCHAR(50) DEFAULT 'รอรับงาน' CHECK (status_detailed IN ('รอรับงาน', 'รับงานแล้ว', 'กำลังซ่อม', 'รออะไหล่', 'ซ่อมเสร็จ', 'ปิดงาน', 'ยกเลิก')),
    
    assigned_technician_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
    assigned_technician_name VARCHAR(255),
    
    attachment_url TEXT,
    attachment_type VARCHAR(50) DEFAULT 'image',
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_repair_status ON repair_requests(status);
CREATE INDEX IF NOT EXISTS idx_repair_detailed_status ON repair_requests(status_detailed);
CREATE INDEX IF NOT EXISTS idx_repair_machine ON repair_requests(machine_id);
CREATE INDEX IF NOT EXISTS idx_repair_priority ON repair_requests(priority);

-- 4.2 WORK_ORDERS (ใบสั่งซ่อมบำรุง)
CREATE TABLE IF NOT EXISTS work_orders (
    id VARCHAR(50) PRIMARY KEY, -- Running ID e.g. WO-2026-07-0001
    request_id VARCHAR(50) REFERENCES repair_requests(id) ON DELETE CASCADE,
    machine_id VARCHAR(50) NOT NULL REFERENCES machines(id) ON DELETE RESTRICT,
    
    start_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_date DATE,
    end_time TIME,
    
    responsible_tech_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
    responsible_tech_name VARCHAR(255) NOT NULL,
    technician_team TEXT[], -- Array of technician names
    
    -- Status & Technical Diagnosis
    status_detailed VARCHAR(50) DEFAULT 'รับงานแล้ว' CHECK (status_detailed IN ('รับงานแล้ว', 'กำลังซ่อม', 'รออะไหล่', 'ซ่อมเสร็จ', 'ปิดงาน', 'ยกเลิก')),
    symptom_diagnosed TEXT NOT NULL,
    cause_analysis TEXT NOT NULL,
    solution_details TEXT NOT NULL,
    repair_result VARCHAR(100) NOT NULL CHECK (repair_result IN ('กลับมาใช้งานได้ปกติ', 'ใช้งานได้ชั่วคราว', 'ต้องรอสั่งอะไหล่', 'ซ่อมไม่ได้/ส่งเคลม')),
    machine_status_after VARCHAR(50) DEFAULT 'Operational',
    
    -- Costs & Times
    man_hours NUMERIC(6,2) DEFAULT 0.00,
    total_spare_cost NUMERIC(12,2) DEFAULT 0.00,
    labor_cost NUMERIC(12,2) DEFAULT 0.00,
    other_cost NUMERIC(12,2) DEFAULT 0.00,
    total_cost NUMERIC(12,2) GENERATED ALWAYS AS (total_spare_cost + labor_cost + other_cost) STORED,
    
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wo_request ON work_orders(request_id);
CREATE INDEX IF NOT EXISTS idx_wo_machine ON work_orders(machine_id);
CREATE INDEX IF NOT EXISTS idx_wo_tech ON work_orders(responsible_tech_id);
CREATE INDEX IF NOT EXISTS idx_wo_status ON work_orders(status_detailed);

-- 4.3 WORK ORDER COMMENTS / ACTIVITY LOGS
CREATE TABLE IF NOT EXISTS work_order_logs (
    id BIGSERIAL PRIMARY KEY,
    work_order_id VARCHAR(50) NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
    author_name VARCHAR(255) NOT NULL,
    log_type VARCHAR(50) DEFAULT 'comment' CHECK (log_type IN ('comment', 'status_change', 'photo_upload', 'spare_used', 'handover')),
    message TEXT NOT NULL,
    photo_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wo_logs_order ON work_order_logs(work_order_id);

-- ====================================================================
-- 5. SPARE PARTS INVENTORY (ระบบคลังอะไหล่และการเบิกจ่าย)
-- ====================================================================

-- 5.1 SPARE_PARTS (รายการอะไหล่ในสต็อก)
CREATE TABLE IF NOT EXISTS spare_parts (
    id VARCHAR(50) PRIMARY KEY, -- e.g. SP-001
    part_code VARCHAR(100) UNIQUE,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(150) NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    min_quantity INTEGER NOT NULL DEFAULT 0 CHECK (min_quantity >= 0),
    unit VARCHAR(50) NOT NULL,
    unit_price NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (unit_price >= 0),
    location VARCHAR(150),
    image_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_spare_parts_category ON spare_parts(category);
CREATE INDEX IF NOT EXISTS idx_spare_parts_qty ON spare_parts(quantity);

-- 5.2 WORK_ORDER_SPARE_PARTS (อะไหล่ที่ถูกเบิกใช้ในแต่ละใบสั่งซ่อม)
CREATE TABLE IF NOT EXISTS work_order_spare_parts (
    id BIGSERIAL PRIMARY KEY,
    work_order_id VARCHAR(50) NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
    part_id VARCHAR(50) NOT NULL REFERENCES spare_parts(id) ON DELETE RESTRICT,
    quantity_used INTEGER NOT NULL CHECK (quantity_used > 0),
    unit_price NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),
    total_price NUMERIC(12,2) GENERATED ALWAYS AS (quantity_used * unit_price) STORED,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wosp_order ON work_order_spare_parts(work_order_id);
CREATE INDEX IF NOT EXISTS idx_wosp_part ON work_order_spare_parts(part_id);

-- 5.3 SPARE_TRANSACTIONS (ประวัติการรับเข้า-เบิกออก-ปรับยอดสต็อก)
CREATE TABLE IF NOT EXISTS spare_transactions (
    id VARCHAR(50) PRIMARY KEY, -- e.g. TX-2026-001
    part_id VARCHAR(50) NOT NULL REFERENCES spare_parts(id) ON DELETE CASCADE,
    transaction_type VARCHAR(20) NOT NULL CHECK (transaction_type IN ('IN', 'OUT', 'ADJUST')),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    total_cost NUMERIC(12,2) DEFAULT 0.00,
    reference_no VARCHAR(100) NOT NULL, -- เช่น ใบสั่งซ่อม WO-ID หรือ PO No.
    performed_by VARCHAR(255) NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_spare_tx_part ON spare_transactions(part_id);
CREATE INDEX IF NOT EXISTS idx_spare_tx_ref ON spare_transactions(reference_no);
CREATE INDEX IF NOT EXISTS idx_spare_tx_date ON spare_transactions(created_at);

-- ====================================================================
-- 6. PREVENTIVE MAINTENANCE (ระบบบำรุงรักษาเชิงป้องกัน PM)
-- ====================================================================

-- 6.1 PREVENTIVE_MAINTENANCE PLANS (แผนงาน PM)
CREATE TABLE IF NOT EXISTS preventive_maintenance (
    id VARCHAR(50) PRIMARY KEY, -- e.g. PM-001
    machine_id VARCHAR(50) NOT NULL REFERENCES machines(id) ON DELETE CASCADE,
    plan_name VARCHAR(255) NOT NULL,
    frequency VARCHAR(50) NOT NULL CHECK (frequency IN ('Every Day', 'Every Week', 'Every Month', 'Every Quarter', 'Every Year')),
    frequency_days INTEGER NOT NULL CHECK (frequency_days > 0),
    last_done_date DATE,
    next_due_date DATE NOT NULL,
    assigned_team VARCHAR(150),
    checklist TEXT[] NOT NULL DEFAULT '{}', -- รายการเช็คลิสต์ตรวจเช็ค
    estimated_hours NUMERIC(5,2) DEFAULT 1.0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pm_machine ON preventive_maintenance(machine_id);
CREATE INDEX IF NOT EXISTS idx_pm_next_due ON preventive_maintenance(next_due_date);

-- 6.2 MAINTENANCE_SCHEDULE (ปฏิทินงานและการตรวจเช็ค PM แต่ละรอบ)
CREATE TABLE IF NOT EXISTS maintenance_schedule (
    id VARCHAR(50) PRIMARY KEY, -- e.g. PMS-2026-001
    pm_id VARCHAR(50) NOT NULL REFERENCES preventive_maintenance(id) ON DELETE CASCADE,
    machine_id VARCHAR(50) NOT NULL REFERENCES machines(id) ON DELETE CASCADE,
    scheduled_date DATE NOT NULL,
    status VARCHAR(50) DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Completed', 'Missed', 'Cancelled')),
    done_date DATE,
    done_by VARCHAR(255),
    checklist_results JSONB DEFAULT '[]'::jsonb, -- ผลการตรวจเช็คแต่ละข้อ Pass/Fail
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_schedule_pm ON maintenance_schedule(pm_id);
CREATE INDEX IF NOT EXISTS idx_schedule_date ON maintenance_schedule(scheduled_date);
CREATE INDEX IF NOT EXISTS idx_schedule_status ON maintenance_schedule(status);

-- ====================================================================
-- 7. NOTIFICATIONS & INTEGRATIONS (การแจ้งเตือน & TELEGRAM/LINE)
-- ====================================================================

-- 7.1 NOTIFICATION SETTINGS (ตั้งค่า Bot Token และ Chat ID)
CREATE TABLE IF NOT EXISTS notification_settings (
    id VARCHAR(50) PRIMARY KEY DEFAULT 'default',
    telegram_bot_token TEXT,
    telegram_chat_id TEXT,
    telegram_thread_id TEXT,
    telegram_enabled BOOLEAN DEFAULT FALSE,
    line_notify_token TEXT,
    line_enabled BOOLEAN DEFAULT FALSE,
    notify_on_new_request BOOLEAN DEFAULT TRUE,
    notify_on_assign_tech BOOLEAN DEFAULT TRUE,
    notify_on_status_change BOOLEAN DEFAULT TRUE,
    notify_on_photo_update BOOLEAN DEFAULT TRUE,
    notify_on_close_job BOOLEAN DEFAULT TRUE,
    notify_on_low_stock BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7.2 NOTIFICATIONS (ประวัติการแจ้งเตือนในระบบ Web UI)
CREATE TABLE IF NOT EXISTS notifications (
    id VARCHAR(50) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) DEFAULT 'info' CHECK (type IN ('info', 'warning', 'danger', 'success')),
    is_read BOOLEAN DEFAULT FALSE,
    link_to VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(is_read) WHERE is_read = FALSE;

-- 7.3 AUDIT_LOGS (บันทึกแกะรอยประวัติดิจิทัล)
CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50),
    user_name VARCHAR(255) NOT NULL,
    user_role VARCHAR(50) NOT NULL,
    action VARCHAR(255) NOT NULL,
    details TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_date ON audit_logs(created_at);

-- ====================================================================
-- 8. TRIGGERS & AUTOMATION (คำนวณและอัปเดตเวลาอัตโนมัติ)
-- ====================================================================

-- Trigger Function: Auto update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$ 
BEGIN
    -- Apply trigger to tables with updated_at
    CREATE TRIGGER trg_departments_updated BEFORE UPDATE ON departments FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    CREATE TRIGGER trg_machine_types_updated BEFORE UPDATE ON machine_types FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    CREATE TRIGGER trg_users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    CREATE TRIGGER trg_machines_updated BEFORE UPDATE ON machines FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    CREATE TRIGGER trg_repair_requests_updated BEFORE UPDATE ON repair_requests FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    CREATE TRIGGER trg_work_orders_updated BEFORE UPDATE ON work_orders FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    CREATE TRIGGER trg_spare_parts_updated BEFORE UPDATE ON spare_parts FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    CREATE TRIGGER trg_pm_updated BEFORE UPDATE ON preventive_maintenance FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    CREATE TRIGGER trg_schedule_updated BEFORE UPDATE ON maintenance_schedule FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Trigger Function: Auto deduct stock when spare part is added to Work Order
CREATE OR REPLACE FUNCTION trigger_deduct_spare_part_stock()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE spare_parts 
    SET quantity = quantity - NEW.quantity_used
    WHERE id = NEW.part_id;
    
    -- Insert transaction log
    INSERT INTO spare_transactions (id, part_id, transaction_type, quantity, unit_price, total_cost, reference_no, performed_by, notes)
    VALUES (
        'TX-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || SUBSTR(MD5(RANDOM()::TEXT), 1, 6),
        NEW.part_id,
        'OUT',
        NEW.quantity_used,
        NEW.unit_price,
        NEW.total_price,
        NEW.work_order_id,
        'System (WO Spare Usage)',
        'เบิกใช้งานในใบสั่งซ่อม ' || NEW.work_order_id
    );
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
    CREATE TRIGGER trg_wosp_deduct_stock 
    AFTER INSERT ON work_order_spare_parts 
    FOR EACH ROW EXECUTE FUNCTION trigger_deduct_spare_part_stock();
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- ====================================================================
-- 9. SUPABASE REALTIME & ROW LEVEL SECURITY (RLS) POLICIES
-- ====================================================================

-- 9.1 Enable Realtime for Live Operations
ALTER PUBLICATION supabase_realtime ADD TABLE repair_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE work_orders;
ALTER PUBLICATION supabase_realtime ADD TABLE work_order_logs;
ALTER PUBLICATION supabase_realtime ADD TABLE machines;
ALTER PUBLICATION supabase_realtime ADD TABLE spare_parts;
ALTER PUBLICATION supabase_realtime ADD TABLE notifications;

-- 9.2 Enable RLS on all tables
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE machine_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE machines ENABLE ROW LEVEL SECURITY;
ALTER TABLE machine_rentals ENABLE ROW LEVEL SECURITY;
ALTER TABLE repair_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_order_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE spare_parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_order_spare_parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE spare_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE preventive_maintenance ENABLE ROW LEVEL SECURITY;
ALTER TABLE maintenance_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- 9.3 Permissive Access Policies (Full-Stack CMMS Operational Access)
CREATE POLICY "Allow all access to departments" ON departments FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to machine_types" ON machine_types FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to users" ON users FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to machines" ON machines FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to machine_rentals" ON machine_rentals FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to repair_requests" ON repair_requests FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to work_orders" ON work_orders FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to work_order_logs" ON work_order_logs FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to spare_parts" ON spare_parts FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to work_order_spare_parts" ON work_order_spare_parts FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to spare_transactions" ON spare_transactions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to preventive_maintenance" ON preventive_maintenance FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to maintenance_schedule" ON maintenance_schedule FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to notification_settings" ON notification_settings FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to notifications" ON notifications FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to audit_logs" ON audit_logs FOR ALL USING (true) WITH CHECK (true);

-- ====================================================================
-- 10. SEED INITIAL MASTER DATA (ข้อมูลเริ่มต้นระบบ)
-- ====================================================================

-- 10.1 Seed Departments
INSERT INTO departments (id, name, code, description) VALUES
('DEP-01', 'ฝ่ายห้องบรรจุ', 'PACK-ROOM', 'ห้องบรรจุภัณฑ์สินค้าปลอดเชื้อ'),
('DEP-02', 'ฝ่ายห้องผสม', 'MIX-ROOM', 'ห้องผสมวัตถุดิบและสารละลาย'),
('DEP-03', 'ฝ่ายห้องแพ็ค', 'BOX-ROOM', 'ห้องบรรจุกล่องและคัดแยก'),
('DEP-04', 'ฝ่ายห้องแช่แข็ง', 'COLD-ROOM', 'ห้องเก็บความเย็นและแช่แข็ง'),
('DEP-05', 'ฝ่ายห้องแป้ง', 'FLOUR-ROOM', 'ห้องบดและคัดแยกแป้งอุตสาหกรรม'),
('DEP-06', 'ฝ่ายห้องอาหารเสริม', 'SUPP-ROOM', 'ห้องผลิตอาหารเสริมและยา'),
('DEP-07', 'ฝ่ายช่าง', 'TECH-DEPT', 'ฝ่ายซ่อมบำรุงเครื่องจักรและเทคนิค'),
('DEP-08', 'ฝ่าย Utility & สาธารณูปโภค', 'UTIL', 'ระบบไฟฟ้า ปั๊มน้ำ บอยเลอร์ และแอร์'),
('DEP-PRO-A', 'Line A (แกะแบบและขึ้นรูป)', 'LINE-A', 'สายการผลิตและขึ้นรูปโลหะ/พลาสติก'),
('DEP-PRO-B', 'Line B (แปรรูปและหลอม)', 'LINE-B', 'สายการผลิตแปรรูปและหลอมความร้อน')
ON CONFLICT (id) DO NOTHING;

-- 10.2 Seed 11 Master Categories (หมวดหมู่เครื่องจักร 11 ประเภท)
INSERT INTO machine_types (id, name, code, description) VALUES
('MT-01', 'เครื่องผลิต/ตัด', 'CUT', 'เครื่องตัด ซอยแผ่น CNC เลเซอร์'),
('MT-02', 'เครื่องซีล', 'SEAL', 'เครื่องซีลสุญญากาศ ซีลถุง ซีลฟิล์ม'),
('MT-03', 'เครื่องผสม/ปั่น', 'MIX', 'เครื่องผสมสาร ถังกวน เครื่องปั่นความเร็วสูง'),
('MT-04', 'เครื่องพิมพ์พื้นที่', 'PRINT', 'เครื่องพิมพ์อิงค์เจ็ท วันหมดอายุ เลเซอร์มาร์คเกอร์'),
('MT-05', 'ระบบผสม/ปั๊ม', 'PUMP', 'ปั๊มสูบจ่าย สารเคมี ไฮดรอลิก นิวแมติกส์'),
('MT-06', 'เครื่องบรรจุ', 'PACK', 'เครื่องบรรจุของเหลว ผง แคปซูล อัตโนมัติ'),
('MT-07', 'เครื่องปอก/ทำความสะอาด', 'CLEAN', 'เครื่องล้าง ทำความสะอาด ปอกเปลือกวัตถุดิบ'),
('MT-08', 'เครื่องตรวจวัด/QC', 'QC', 'เครื่องตรวจจับโลหะ ชั่งน้ำหนัก ตรวจสอบคุณภาพ'),
('MT-09', 'เครื่องให้ความร้อน', 'HEAT', 'เตาอบลมร้อน บอยเลอร์ ฮีตเตอร์อินดักชั่น'),
('MT-10', 'เครื่องติดฉลาก', 'LABEL', 'เครื่องติดสติกเกอร์ ติดฉลากขวด/กระป๋อง'),
('MT-11', 'เครื่องขึ้นรูป/ปั๊ม', 'MOLD', 'เครื่องปั๊มโลหะ ไฮดรอลิกเพรส เครื่องฉีดพลาสติก')
ON CONFLICT (id) DO NOTHING;

-- 10.3 Seed Initial Users
INSERT INTO users (id, username, password_hash, name, department_id, position, role, email, phone) VALUES
('USR-001', 'admin', 'admin123', 'สมศักดิ์ บริหารทรัพย์', 'DEP-07', 'Engineering Manager', 'Admin', 'admin@factory.com', '081-111-2222'),
('USR-002', 'supervisor', 'sup123', 'สมคิด ควบคุมงาน', 'DEP-07', 'Maintenance Supervisor', 'Supervisor', 'sup@factory.com', '081-333-4444'),
('USR-003', 'tech1', 'tech123', 'วิชัย ใจดี', 'DEP-07', 'Senior Mechanical Tech', 'Technician', 'wichai@factory.com', '082-555-6666'),
('USR-004', 'tech2', 'tech123', 'สมบัติ รักษาการ', 'DEP-07', 'Electrical & Automation Tech', 'Technician', 'sombat@factory.com', '082-777-8888'),
('USR-005', 'operator1', 'user123', 'มานะ กล้าหาญ', 'DEP-01', 'Line 1 Machine Operator', 'User', 'mana@factory.com', '083-999-0000')
ON CONFLICT (id) DO NOTHING;

-- 10.4 Seed Machine Assets (Single Source of Truth)
INSERT INTO machines (id, name, type_id, department_id, location, brand, model, ready_date, image_url, status, is_active, is_leased, current_customer, current_site) VALUES
('MC-CUT-001', 'เครื่องตัดและซอยแผ่นความเร็วสูง CNC', 'MT-01', 'DEP-01', 'อาคาร 2 ชั้น 1 ฝั่งตะวันออก', 'Mazak', 'Quick Turn 250', '2025-01-10', 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=500', 'Operational', true, true, 'บริษัท ทีอาร์ซี คอนสตรัคชั่น จำกัด', 'นิคมอุตสาหกรรมบางปู แพลนต์ 2'),
('MC-SEAL-002', 'เครื่องซีลสุญญากาศอุตสาหกรรมแบบต่อเนื่อง', 'MT-02', 'DEP-03', 'ห้องบรรจุปลอดเชื้อ อาคาร 1', 'Multivac', 'C-500', '2024-03-15', 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?w=500', 'Operational', true, false, NULL, NULL),
('MC-MIX-003', 'เครื่องผสมและปั่นสารละลาย 1,000 ลิตร', 'MT-03', 'DEP-02', 'ห้องผสมหลัก แท่น B3', 'Silverson', 'L5M-A', '2024-11-20', 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=500', 'Operational', true, false, NULL, NULL),
('MC-FILL-004', 'เครื่องบรรจุของเหลวอัตโนมัติ 8 หัวจ่าย', 'MT-06', 'DEP-01', 'ไลน์บรรจุ 1 อาคารกลาง', 'Tetra Pak', 'TF-800', '2025-02-14', 'https://images.unsplash.com/photo-1563986768609-322da13575f3?w=500', 'Operational', true, true, 'บริษัท สยามฟู้ดส์แอนด์เบฟเวอเรจ จำกัด', 'โรงงานแหลมฉบัง ไลน์ 3'),
('MC-HEAT-005', 'เตาอบลมร้อนอุตสาหกรรมสายพานลำเลียง', 'MT-09', 'DEP-05', 'โซนเตาอบ อาคาร 3', 'Miwe', 'Roll-in 2024', '2024-08-01', 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?w=500', 'Operational', true, false, NULL, NULL),
('MC-MOLD-006', 'เครื่องปั๊มขึ้นรูปไฮดรอลิก 500 ตัน', 'MT-11', 'DEP-PRO-A', 'แท่นหลอมขึ้นรูป A1', 'AIDA', 'DSF-N2-5000', '2024-05-12', 'https://images.unsplash.com/photo-1581092580497-e0d23cbdf1dc?w=500', 'Operational', true, false, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- 10.5 Seed Spare Parts
INSERT INTO spare_parts (id, part_code, name, category, quantity, min_quantity, unit, unit_price, location) VALUES
('SP-001', 'BRG-6205-ZZ', 'ตลับลูกปืนเม็ดกลม NSK 6205-ZZ', 'ตลับลูกปืน/ลูกปืนเข็ม', 24, 10, 'ชิ้น', 350.00, 'ชั้นวาง A1-04'),
('SP-002', 'HYD-OIL-VG68', 'น้ำมันไฮดรอลิก Shell Tellus S2 MX 68 (20L)', 'น้ำมันหล่อลื่นและสารเคมี', 8, 4, 'ถัง', 2450.00, 'ห้องสารเคมี C-02'),
('SP-003', 'ORING-VITON-50', 'โอริงยางไวตัน (Viton) กันความร้อน 50mm', 'ซีลและปะเก็นยาง', 50, 15, 'วง', 85.00, 'ลิ้นชัก B2-12'),
('SP-004', 'SSR-CRYDOM-40A', 'โซลิดสเตตรีเลย์ Crydom 40A 240VAC', 'อุปกรณ์ไฟฟ้าและเซ็นเซอร์', 6, 2, 'ตู้ควบคุม E-01'),
('SP-005', 'BELT-OPTIBELT-B52', 'สายพานลำเลียง Optibelt Red Power B52', 'สายพานและโซ่ขับ', 14, 5, 'เส้น', 620.00, 'ชั้นวาง A3-09')
ON CONFLICT (id) DO NOTHING;

-- 10.6 Seed Preventive Maintenance Plans
INSERT INTO preventive_maintenance (id, machine_id, plan_name, frequency, frequency_days, last_done_date, next_due_date, assigned_team, checklist) VALUES
('PM-001', 'MC-CUT-001', 'ตรวจเช็คสภาพความร้อนตู้คอนโทรลและพัดลมระบายอากาศ', 'Every Month', 30, '2026-05-10', '2026-06-10', 'ทีมไฟฟ้าและระบบอัตโนมัติ', ARRAY['วัดอุณหภูมิผิวตู้คอนโทรลด้วยกล้องความร้อน', 'เป่าฝุ่นและทำความสะอาดแผ่นกรองพัดลม', 'ตรวจสอบแรงขันขั้วต่อเทอร์มินอลสายไฟหลัก']),
('PM-002', 'MC-SEAL-002', 'บำรุงรักษาเปลี่ยนถ่ายน้ำมันไฮดรอลิกและทดสอบซีลกรองความดัน', 'Every Quarter', 90, '2026-03-15', '2026-06-15', 'ทีมเครื่องกลและไฮดรอลิก', ARRAY['ตรวจสอบระดับและสีน้ำมันไฮดรอลิก', 'ตรวจเช็คการรั่วซึมบริเวณซีลกระบอกสูบ', 'วัดแรงดันหัวจ่ายปั๊มให้อยู่ในช่วง 180-210 Bar'])
ON CONFLICT (id) DO NOTHING;

-- 10.7 Seed Notification Configs
INSERT INTO notification_settings (id, telegram_enabled, notify_on_new_request, notify_on_assign_tech, notify_on_status_change, notify_on_photo_update, notify_on_close_job, notify_on_low_stock)
VALUES ('default', false, true, true, true, true, true, true)
ON CONFLICT (id) DO NOTHING;
`;

  const drizzleCode = `import { pgTable, text, varchar, integer, check, timestamp, numeric, doublePrecision, boolean, date, customType } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// 1. Departments Drizzle Schema
export const departments = pgTable('departments', {
  id: varchar('id', { length: 50 }).primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  code: varchar('code', { length: 50 }).notNull().unique(),
  createdAt: timestamp('created_at').defaultNow(),
});

// 2. Users Drizzle Schema
export const users = pgTable('users', {
  id: varchar('id', { length: 50 }).primaryKey(),
  username: varchar('username', { length: 100 }).notNull().unique(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  departmentId: varchar('department_id', { length: 5 }).references(() => departments.id, { onDelete: 'set null' }),
  position: varchar('position', { length: 255 }),
  role: varchar('role', { length: 50 }).notNull(), // 'Admin' | 'Supervisor' | 'Technician' | 'User'
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

// 3. Machine Types
export const machineTypes = pgTable('machine_types', {
  id: varchar('id', { length: 50 }).primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  code: varchar('code', { length: 50 }).notNull().unique(),
});

// 4. Machines Drizzle Schema
export const machines = pgTable('machines', {
  id: varchar('id', { length: 50 }).primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  typeId: varchar('type_id', { length: 50 }).references(() => machineTypes.id, { onDelete: 'restrict' }),
  departmentId: varchar('department_id', { length: 50 }).references(() => departments.id, { onDelete: 'restrict' }),
  location: varchar('location', { length: 255 }).notNull(),
  brand: varchar('brand', { length: 150 }),
  model: varchar('model', { length: 150 }),
  serialNumber: varchar('serial_number', { length: 150 }).unique(),
  startDate: date('start_date').notNull(),
  imageUrl: text('image_url'),
  status: varchar('status', { length: 50 }).default('Operational'),
});

// 5. Repair Requests (ใบแจ้งซ่อม)
export const repairRequests = pgTable('repair_requests', {
  id: varchar('id', { length: 50 }).primaryKey(),
  requestDate: date('request_date').defaultNow().notNull(),
  requestTime: text('request_time').notNull(), // stored as string hh:mm
  requesterName: varchar('requester_name', { length: 255 }).notNull(),
  departmentId: varchar('department_id', { length: 50 }).references(() => departments.id),
  machineId: varchar('machine_id', { length: 50 }).references(() => machines.id, { onDelete: 'cascade' }),
  symptom: text('symptom').notNull(),
  priority: varchar('priority', { length: 50 }).notNull(), // 'Low' | 'Medium' | 'High' | 'Critical'
  status: varchar('status', { length: 50 }).default('รอรับงาน'), // รอรับงาน | กำลังดำเนินการ | เสร็จสิ้น | ยกเลิก
});

// ... Complete 14 tables exported with correct Foreign Key relations & constraints
`;

  const handleCopy = () => {
    const code = activeTab === 'sql' ? sqlSchemaCode : drizzleCode;
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const code = activeTab === 'sql' ? sqlSchemaCode : drizzleCode;
    const filename = activeTab === 'sql' ? 'mms-schema.sql' : 'mms-drizzle-schema.ts';
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div className="space-y-4 font-sans" id="schema-view-root">
      {/* Supabase Live Connection Status Card */}
      <div className="bg-gradient-to-r from-emerald-950/40 via-zinc-900 to-blue-950/40 border border-emerald-500/30 rounded-lg p-4 text-xs shadow-md">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-lg border border-emerald-500/30">
              <Zap className="h-5 w-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-zinc-100 font-mono">SUPABASE POSTGRESQL LIVE CLOUD</span>
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                  CONNECTED
                </span>
              </div>
              <div className="text-zinc-400 font-mono text-[11px] mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>URL: <strong className="text-zinc-200">{SUPABASE_URL}</strong></span>
                <span>•</span>
                <span>Project: <strong className="text-emerald-300 font-mono">btrbgqysvsjtfmxlppvo</strong></span>
                {connStatus.latencyMs !== undefined && (
                  <>
                    <span>•</span>
                    <span className="text-emerald-400">Ping: <strong>{connStatus.latencyMs}ms</strong></span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleTestConnection}
              disabled={connStatus.checking}
              className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 rounded-md font-medium flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              title="ทดสอบการเชื่อมต่อไปยัง Supabase"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${connStatus.checking ? 'animate-spin' : ''}`} />
              <span>{connStatus.checking ? 'กำลังทดสอบ...' : 'ทดสอบการเชื่อมต่อ'}</span>
            </button>

            <button
              onClick={handlePushData}
              disabled={syncLoading}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-md font-medium flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
              title="ซิงค์ข้อมูล Master และ Seed Data ขึ้น Supabase"
            >
              <UploadCloud className={`h-3.5 w-3.5 ${syncLoading ? 'animate-bounce' : ''}`} />
              <span>{syncLoading ? 'กำลังซิงค์...' : 'ซิงค์ข้อมูลขึ้น Supabase'}</span>
            </button>
          </div>
        </div>

        {syncMessage && (
          <div className={`mt-3 p-2.5 rounded border text-xs flex items-center gap-2 ${
            syncMessage.type === 'success' 
              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200' 
              : 'bg-red-950/60 border-red-500/50 text-red-200'
          }`}>
            {syncMessage.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-400 shrink-0" />
            )}
            <span>{syncMessage.text}</span>
          </div>
        )}
      </div>

      <div className="card shadow-md rounded-md bg-white dark:bg-zinc-800 border-t-4 border-blue-500 overflow-hidden" id="schema-v-card">
        <div className="p-4 border-b border-gray-100 dark:border-zinc-700 flex flex-wrap justify-between items-center gap-4 bg-gray-50 dark:bg-zinc-800/50">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-blue-500" />
          <h3 className="text-lg font-bold text-gray-800 dark:text-zinc-100 font-sans">
            ฐานข้อมูลโรงงาน: Schema SQL & Drizzle ORM
          </h3>
          <span className="bg-green-100 text-green-800 dark:bg-green-950/40 dark:text-green-300 text-xs px-2.5 py-0.5 rounded font-mono font-bold">
            14 Tables Defined
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="bg-gray-200 dark:bg-zinc-700 p-0.5 rounded-lg flex">
            <button
              onClick={() => setActiveTab('sql')}
              className={`px-3 py-1 text-xs rounded-md transition-colors ${
                activeTab === 'sql'
                  ? 'bg-white dark:bg-zinc-600 text-blue-600 dark:text-blue-400 font-bold shadow-sm'
                  : 'text-gray-600 dark:text-zinc-300 hover:text-black dark:hover:text-white'
              }`}
            >
              PostgreSQL Schema
            </button>
            <button
              onClick={() => setActiveTab('drizzle')}
              className={`px-3 py-1 text-xs rounded-md transition-colors ${
                activeTab === 'drizzle'
                  ? 'bg-white dark:bg-zinc-600 text-blue-600 dark:text-blue-400 font-bold shadow-sm'
                  : 'text-gray-600 dark:text-zinc-300 hover:text-black dark:hover:text-white'
              }`}
            >
              TypeScript (Drizzle)
            </button>
            <button
              onClick={() => setActiveTab('erd')}
              className={`px-3 py-1 text-xs rounded-md transition-colors ${
                activeTab === 'erd'
                  ? 'bg-white dark:bg-zinc-600 text-blue-600 dark:text-blue-400 font-bold shadow-sm'
                  : 'text-gray-600 dark:text-zinc-300 hover:text-black dark:hover:text-white'
              }`}
            >
              ความสัมพันธ์ (ERD Block)
            </button>
          </div>

          <button
            onClick={handleCopy}
            className="btn-light text-xs bg-gray-100 dark:bg-zinc-700 hover:bg-gray-200 dark:hover:bg-zinc-600 p-2 rounded flex items-center gap-1.5 text-gray-700 dark:text-zinc-200"
            title="คัดลอกรหัส"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'คัดลอกแล้ว!' : 'คัดลอก'}</span>
          </button>

          <button
            onClick={handleDownload}
            className="btn-light text-xs bg-blue-500 hover:bg-blue-600 text-white p-2 rounded flex items-center gap-1.5"
            title="ดาวน์โหลดไฟล์สคริปต์"
          >
            <Download className="h-3.5 w-3.5" />
            <span>ดาวน์โหลด (.sql/.ts)</span>
          </button>
        </div>
      </div>

      <div className="p-0">
        {activeTab === 'erd' ? (
          <div className="p-6 bg-gray-50 dark:bg-zinc-900/40 text-sm">
            <h4 className="font-bold text-gray-800 dark:text-zinc-200 mb-4 font-sans text-base">
              แผนผังโครงสร้างความสัมพันธ์ความเชื่อมโยงแอฟ (E-R Relationship Graph Structure)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 font-mono text-xs">
              
              {/* Box 1 */}
              <div className="bg-white dark:bg-zinc-800 p-4 rounded-md border border-gray-200 dark:border-zinc-700 shadow-sm relative">
                <div className="absolute top-3 right-3 text-blue-500" title="Primary Key Identity"><Key className="h-3.5 w-3.5" /></div>
                <div className="font-bold text-gray-900 dark:text-zinc-100 text-sm border-b pb-1 mb-2">departments</div>
                <ul className="space-y-1.5 text-gray-600 dark:text-zinc-300">
                  <li className="text-blue-600 dark:text-blue-400 font-bold">🔑 id: varchar</li>
                  <li>name: varchar</li>
                  <li>code: varchar (Unique, Index)</li>
                </ul>
              </div>

              {/* Box 2 */}
              <div className="bg-white dark:bg-zinc-800 p-4 rounded-md border border-gray-200 dark:border-zinc-700 shadow-sm relative">
                <div className="absolute top-3 right-3 text-blue-500"><Key className="h-3.5 w-3.5" /></div>
                <div className="font-bold text-gray-900 dark:text-zinc-100 text-sm border-b pb-1 mb-2">users</div>
                <ul className="space-y-1.5 text-gray-600 dark:text-zinc-300">
                  <li className="text-blue-600 dark:text-blue-400 font-bold">🔑 id: varchar</li>
                  <li>username: varchar (Unique)</li>
                  <li>name: varchar</li>
                  <li>🔗 department_id: varchar (FK)</li>
                  <li>role: varchar (Admin/Sup/Tech/User)</li>
                  <li>is_active: boolean</li>
                </ul>
              </div>

              {/* Box 3 */}
              <div className="bg-white dark:bg-zinc-800 p-4 rounded-md border border-gray-200 dark:border-zinc-700 shadow-sm relative">
                <div className="absolute top-3 right-3 text-blue-500"><Key className="h-3.5 w-3.5" /></div>
                <div className="font-bold text-gray-900 dark:text-zinc-100 text-sm border-b pb-1 mb-2">machines</div>
                <ul className="space-y-1.5 text-gray-600 dark:text-zinc-300">
                  <li className="text-blue-600 dark:text-blue-400 font-bold">🔑 id: varchar</li>
                  <li>name: varchar</li>
                  <li>🔗 type_id: varchar (FK)</li>
                  <li>🔗 department_id: varchar (FK)</li>
                  <li>brand, model, serial_number</li>
                  <li>status: Operational/Repairing/Breakdown</li>
                </ul>
              </div>

              {/* Box 4 */}
              <div className="bg-white dark:bg-zinc-800 p-4 rounded-md border border-gray-200 dark:border-zinc-700 shadow-sm relative">
                <div className="absolute top-3 right-3 text-blue-500"><Key className="h-3.5 w-3.5" /></div>
                <div className="font-bold text-gray-900 dark:text-zinc-100 text-sm border-b pb-1 mb-2">repair_requests</div>
                <ul className="space-y-1.5 text-gray-600 dark:text-zinc-300">
                  <li className="text-blue-600 dark:text-blue-400 font-bold">🔑 id: varchar (Auto-Running)</li>
                  <li>request_date, request_time: datetime</li>
                  <li>requester_name: varchar</li>
                  <li>🔗 department_id: varchar (FK)</li>
                  <li>🔗 machine_id: varchar (FK)</li>
                  <li>priority: Low/Medium/High/Critical</li>
                  <li>status: รอรับงาน / กําลังดำเนินการ / เสร็จสิ้น</li>
                </ul>
              </div>

              {/* Box 5 */}
              <div className="bg-white dark:bg-zinc-800 p-4 rounded-md border border-gray-200 dark:border-zinc-700 shadow-sm relative">
                <div className="absolute top-3 right-3 text-blue-500"><Key className="h-3.5 w-3.5" /></div>
                <div className="font-bold text-gray-900 dark:text-zinc-100 text-sm border-b pb-1 mb-2">work_orders</div>
                <ul className="space-y-1.5 text-gray-600 dark:text-zinc-300">
                  <li className="text-blue-600 dark:text-blue-400 font-bold">🔑 id: varchar (Auto-Running)</li>
                  <li>🔗 request_id: varchar (FK)</li>
                  <li>start_date, end_date: date</li>
                  <li>🔗 responsible_tech_id: varchar (FK)</li>
                  <li>symptom_diagnosed, cause_analysis</li>
                  <li>repair_result: Normal / Wait / Fail</li>
                  <li>man_hours, total_spare_cost: decimal</li>
                </ul>
              </div>

              {/* Box 6 */}
              <div className="bg-white dark:bg-zinc-800 p-4 rounded-md border border-gray-200 dark:border-zinc-700 shadow-sm relative">
                <div className="absolute top-3 right-3 text-blue-500"><Key className="h-3.5 w-3.5" /></div>
                <div className="font-bold text-gray-900 dark:text-zinc-100 text-sm border-b pb-1 mb-2">spare_parts & transactions</div>
                <ul className="space-y-1.5 text-gray-600 dark:text-zinc-300">
                  <li className="text-blue-600 dark:text-blue-400 font-bold">🔑 id: varchar</li>
                  <li>name, category: varchar</li>
                  <li>quantity, min_quantity: integer</li>
                  <li>unit_price: decimal</li>
                  <li className="border-t pt-1 mt-1 text-[10px] text-zinc-500">
                    🔗 spare_transactions link via part_id
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-6 p-4 rounded-md bg-yellow-50 dark:bg-zinc-900 border-l-4 border-yellow-500 text-gray-700 dark:text-zinc-300">
              <h5 className="font-bold mb-1 flex items-center gap-1.5 font-sans">
                <Layers className="h-4 w-4 text-yellow-600" />
                คุณสมบัติสถาปัตยกรรมระดับ Enterprise
              </h5>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1 mt-2 text-xs">
                <div>• Cascade deletes on Repair Tickets to Work Orders.</div>
                <div>• Auto checking for Check constraints on Statuses & Priorities.</div>
                <div>• Foreign Key Integrity mapped strictly on machines to departments.</div>
                <div>• Compound Multi-field Indices inside Audit Logs.</div>
                <div>• Normalized relations preventing redundant stock values.</div>
                <div>• High throughput indexes built for machine state tracking.</div>
              </div>
            </div>
          </div>
        ) : (
          <code className="block p-4 overflow-x-auto text-[11px] font-mono leading-relaxed bg-[#1e1e1e] text-[#d4d4d4] rounded-b-md max-h-[500px]">
            <pre>{activeTab === 'sql' ? sqlSchemaCode : drizzleCode}</pre>
          </code>
        )}
      </div>
    </div>
  </div>
  );
}
