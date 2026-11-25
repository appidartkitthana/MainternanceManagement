/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * CMMS Executive & Operational Dashboard
 * 100% Real-Time Data Driven from Firebase Cloud Firestore Database.
 */

import React, { useMemo, useState } from 'react';
import { 
  Machine, RepairRequest, WorkOrder, SparePart, 
  SystemNotification, AuditLog 
} from '../types';
import { 
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, LineChart, Line, AreaChart, Area
} from 'recharts';
import { 
  Wrench, Activity, AlertTriangle, ShieldCheck, DollarSign, Clock, Settings, 
  ArrowRight, Database, RefreshCw, Zap, PlusCircle, CheckCircle2, 
  Package, ChevronRight, AlertOctagon, TrendingUp, Cpu, Flame, Layers
} from 'lucide-react';
import { FIREBASE_CONFIG_INFO } from '../lib/firebase';

interface DashboardViewProps {
  machines: Machine[];
  repairRequests: RepairRequest[];
  workOrders: WorkOrder[];
  spareParts: SparePart[];
  notifications: SystemNotification[];
  auditLogs: AuditLog[];
  onNavigateToView: (view: string) => void;
  triggerNotification: (title: string, message: string, type: 'info' | 'warning' | 'danger' | 'success') => void;
  onNavigateToWorkOrderWithReq: (reqId: string) => void;
  onRefreshData?: () => Promise<void>;
  onSeedData?: () => Promise<void>;
}

export default function DashboardView({
  machines,
  repairRequests,
  workOrders,
  spareParts,
  notifications,
  auditLogs,
  onNavigateToView,
  triggerNotification,
  onNavigateToWorkOrderWithReq,
  onRefreshData,
  onSeedData
}: DashboardViewProps) {
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleManualRefresh = async () => {
    if (onRefreshData) {
      setIsRefreshing(true);
      try {
        await onRefreshData();
        triggerNotification('ซิงค์ข้อมูลสำเร็จ', 'อัปเดตข้อมูลสดล่าสุดจาก Firebase Cloud Firestore เรียบร้อย', 'success');
      } catch (err: any) {
        triggerNotification('เกิดข้อผิดพลาด', err.message || 'ไม่สามารถเชื่อมต่อฐานข้อมูล Firebase ได้', 'danger');
      } finally {
        setIsRefreshing(false);
      }
    }
  };

  // -------------------------------------------------------------
  // DYNAMIC COMPUTED TELEMETRY & KPIS (100% REAL FROM FIREBASE)
  // -------------------------------------------------------------
  const stats = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    
    // 1. Repair Request Counts
    const todayRepairs = repairRequests.filter(r => r.requestDate === todayStr).length;
    const pendingTickets = repairRequests.filter(r => r.status === 'รอรับงาน').length;
    const activeRepairs = repairRequests.filter(r => r.status === 'กำลังดำเนินการ').length;
    const completedRepairs = repairRequests.filter(r => r.status === 'เสร็จสิ้น').length;
    const criticalTickets = repairRequests.filter(r => r.priority === 'Critical' && r.status !== 'เสร็จสิ้น').length;

    // 2. Machine Availability & Breakdown Status
    const totalMachines = machines.length;
    const operationalMachines = machines.filter(m => m.status === 'Operational').length;
    const repairingMachines = machines.filter(m => m.status === 'Repairing').length;
    const breakdownMachines = machines.filter(m => m.status === 'Breakdown').length;
    const decommissionedMachines = machines.filter(m => m.status === 'Decommissioned').length;
    const activeMachinesCount = totalMachines - decommissionedMachines;

    const availabilityRate = activeMachinesCount > 0 
      ? Math.round((operationalMachines / activeMachinesCount) * 100) 
      : 100;

    // 3. Top Breakdown Machine Calculation
    const machineCounts: Record<string, number> = {};
    repairRequests.forEach(r => {
      if (r.machineId) {
        machineCounts[r.machineId] = (machineCounts[r.machineId] || 0) + 1;
      }
    });

    let topBrokenMachineId = '';
    let topCount = 0;
    Object.entries(machineCounts).forEach(([mId, count]) => {
      if (count > topCount) {
        topCount = count;
        topBrokenMachineId = mId;
      }
    });
    const brokenMachineObj = machines.find(m => m.id === topBrokenMachineId);
    const topMachineDisplay = brokenMachineObj 
      ? `${brokenMachineObj.name} (${topBrokenMachineId})` 
      : (topBrokenMachineId ? topBrokenMachineId : 'ไม่มีประวัติชำรุด');

    // 4. Financials & Costs
    const totalSparesCost = workOrders.reduce((sum, wo) => sum + (Number(wo.totalSpareCost) || 0), 0);
    const totalLaborAndOtherCost = workOrders.reduce((sum, wo) => sum + (Number(wo.otherCost) || 0), 0);
    const grandTotalMaintenanceCost = totalSparesCost + totalLaborAndOtherCost;

    // 5. MTTR (Mean Time to Repair in hours)
    let totalManHours = 0;
    let completedOrdersCount = 0;
    workOrders.forEach(wo => {
      if (wo.manHours && wo.manHours > 0) {
        totalManHours += Number(wo.manHours);
        completedOrdersCount++;
      }
    });
    const mttr = completedOrdersCount > 0 ? (totalManHours / completedOrdersCount) : 0;

    // 6. MTBF (Mean Time Between Failures in hours)
    const baseRunningHours = (activeMachinesCount || 1) * 30 * 24; // 30 days runtime
    let totalDowntimeHours = 0;
    workOrders.forEach(wo => {
      const req = repairRequests.find(r => r.id === wo.requestId);
      if (req && req.requestDate) {
        const startDt = new Date(`${req.requestDate}T${req.requestTime || '08:00'}:00`);
        const endDt = wo.endDate 
          ? new Date(`${wo.endDate}T${wo.endTime || '17:00'}:00`) 
          : new Date();
        const diffMs = Math.max(0, endDt.getTime() - startDt.getTime());
        const diffHrs = diffMs / (1000 * 60 * 60);
        totalDowntimeHours += diffHrs;
      }
    });

    const failureIncidents = repairRequests.length;
    const mtbf = failureIncidents > 0 
      ? Math.max(1, Math.round(((baseRunningHours - totalDowntimeHours) / failureIncidents) * 10) / 10)
      : 720;

    // 7. Low Stock Parts Count
    const lowStockParts = spareParts.filter(p => Number(p.quantity) <= Number(p.minQuantity));

    return {
      todayRepairs,
      pendingTickets,
      activeRepairs,
      completedRepairs,
      criticalTickets,
      totalMachines,
      operationalMachines,
      repairingMachines,
      breakdownMachines,
      availabilityRate,
      topMachineDisplay,
      topCount,
      totalSparesCost,
      totalLaborAndOtherCost,
      grandTotalMaintenanceCost,
      mttr: Math.round(mttr * 100) / 100,
      mtbf,
      lowStockParts
    };
  }, [machines, repairRequests, workOrders, spareParts]);

  // -------------------------------------------------------------
  // RECHARTS DATA 1: Dynamic Ticket Status Donut
  // -------------------------------------------------------------
  const pieData = useMemo(() => {
    return [
      { name: 'รอรับงาน (Pending)', value: stats.pendingTickets, color: '#ef4444' },
      { name: 'กำลังดำเนินการ (In Progress)', value: stats.activeRepairs, color: '#f59e0b' },
      { name: 'เสร็จสิ้น (Completed)', value: stats.completedRepairs, color: '#10b981' }
    ].filter(d => d.value > 0);
  }, [stats.pendingTickets, stats.activeRepairs, stats.completedRepairs]);

  // -------------------------------------------------------------
  // RECHARTS DATA 2: Dynamic Monthly Cost Aggregation
  // -------------------------------------------------------------
  const monthlyExpenseData = useMemo(() => {
    const monthMap: Record<string, { spares: number; other: number; count: number }> = {};
    const thMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

    // Group actual work orders by month
    workOrders.forEach(wo => {
      const dateStr = wo.endDate || wo.startDate || new Date().toISOString();
      const dt = new Date(dateStr);
      if (!isNaN(dt.getTime())) {
        const monthKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        const label = `${thMonths[dt.getMonth()]} ${String(dt.getFullYear() + 543).slice(2)}`;
        
        if (!monthMap[monthKey]) {
          monthMap[monthKey] = { spares: 0, other: 0, count: 0 };
        }
        monthMap[monthKey].spares += Number(wo.totalSpareCost) || 0;
        monthMap[monthKey].other += Number(wo.otherCost) || 0;
        monthMap[monthKey].count += 1;
      }
    });

    const keys = Object.keys(monthMap).sort();
    if (keys.length === 0) {
      // Current active month baseline if empty
      const cur = new Date();
      return [{
        month: `${thMonths[cur.getMonth()]} (ปัจจุบัน)`,
        spares: stats.totalSparesCost,
        other: stats.totalLaborAndOtherCost
      }];
    }

    return keys.map(k => {
      const [year, month] = k.split('-');
      const mIdx = parseInt(month, 10) - 1;
      return {
        month: `${thMonths[mIdx]} ${String(parseInt(year, 10) + 543).slice(2)}`,
        spares: monthMap[k].spares,
        other: monthMap[k].other
      };
    });
  }, [workOrders, stats.totalSparesCost, stats.totalLaborAndOtherCost]);

  // -------------------------------------------------------------
  // RECHARTS DATA 3: Dynamic Downtime Trend by Work Order
  // -------------------------------------------------------------
  const downtimeTrendData = useMemo(() => {
    const trendList: { label: string; hours: number; orderId: string }[] = [];

    workOrders.forEach(wo => {
      const req = repairRequests.find(r => r.id === wo.requestId);
      let hours = Number(wo.manHours) || 1.5;

      if (req && req.requestDate) {
        const startDt = new Date(`${req.requestDate}T${req.requestTime || '08:00'}:00`);
        const endDt = wo.endDate 
          ? new Date(`${wo.endDate}T${wo.endTime || '17:00'}:00`) 
          : new Date();
        const diffHrs = Math.max(0.5, (endDt.getTime() - startDt.getTime()) / (1000 * 60 * 60));
        hours = Math.round(diffHrs * 10) / 10;
      }

      const dateLabel = wo.endDate ? wo.endDate.slice(5) : (wo.startDate ? wo.startDate.slice(5) : 'ล่าสุด');
      trendList.push({
        label: `${dateLabel} (${wo.id})`,
        hours,
        orderId: wo.id
      });
    });

    return trendList.slice(-8); // Show latest 8 events
  }, [workOrders, repairRequests]);

  // -------------------------------------------------------------
  // RECHARTS DATA 4: Top 5 Breakdown Machines Ranking
  // -------------------------------------------------------------
  const topMachinesData = useMemo(() => {
    const counts: Record<string, number> = {};
    repairRequests.forEach(r => {
      if (r.machineId) {
        counts[r.machineId] = (counts[r.machineId] || 0) + 1;
      }
    });

    return Object.entries(counts)
      .map(([mId, count]) => {
        const machine = machines.find(m => m.id === mId);
        return {
          name: machine ? `${machine.name} (${mId})` : mId,
          machineId: mId,
          count
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [repairRequests, machines]);

  // Recent Live Repair Requests
  const recentTickets = useMemo(() => {
    return [...repairRequests]
      .sort((a, b) => (b.id > a.id ? 1 : -1))
      .slice(0, 5);
  }, [repairRequests]);

  return (
    <div className="space-y-6 font-sans" id="cmms-live-dashboard">

      {/* FIREBASE CLOUD FIRESTORE LIVE ENGINE STATUS BAR */}
      <div className="bg-gradient-to-r from-slate-900 via-zinc-900 to-amber-950/60 border border-amber-500/30 rounded-lg p-4 shadow-md text-zinc-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-lg border border-amber-500/40">
            <Flame className="h-5 w-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-sm text-white tracking-wide">FIREBASE CLOUD FIRESTORE LIVE</span>
              <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1 font-mono">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                100% REALTIME SYNC
              </span>
            </div>
            <div className="text-zinc-400 font-mono text-[11px] mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>Project: <strong className="text-zinc-200">{FIREBASE_CONFIG_INFO.projectId}</strong></span>
              <span>•</span>
              <span>DB: <strong className="text-amber-300">{FIREBASE_CONFIG_INFO.databaseId.slice(0, 28)}...</strong></span>
              <span>•</span>
              <span>สินทรัพย์สด: <strong className="text-emerald-300 font-mono">{machines.length} เครื่องจักร</strong></span>
              <span>•</span>
              <span>งานแจ้งซ่อม: <strong className="text-blue-300 font-mono">{repairRequests.length} ใบงาน</strong></span>
              <span>•</span>
              <span>คลังอะไหล่: <strong className="text-purple-300 font-mono">{spareParts.length} รายการ</strong></span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 rounded-md font-medium text-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            title="ดึงข้อมูลสดล่าสุดจาก Firebase Cloud Firestore"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-amber-400' : ''}`} />
            <span>{isRefreshing ? 'กำลังซิงค์...' : 'รีเฟรชข้อมูลสด'}</span>
          </button>

          <button
            onClick={() => onNavigateToView('repair')}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-md font-medium text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>แจ้งซ่อมด่วน</span>
          </button>
        </div>
      </div>

      {/* 4 CORE EXECUTIVE METRICS ROW */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* CARD 1: PENDING & IN-PROGRESS REPAIRS */}
        <div className="bg-white dark:bg-zinc-800 p-4 rounded-lg shadow-sm border border-gray-150 dark:border-zinc-700 flex flex-col justify-between hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-500 dark:text-zinc-400 uppercase tracking-wide">
              งานแจ้งซ่อมรอดำเนินการ
            </span>
            <div className="p-2 bg-red-50 dark:bg-red-950/30 text-red-500 rounded-lg">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>

          <div className="my-2">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold font-mono text-gray-900 dark:text-white">
                {stats.pendingTickets + stats.activeRepairs}
              </span>
              <span className="text-xs text-gray-500 dark:text-zinc-400">ใบงานสะสม</span>
            </div>
            <div className="flex items-center gap-2 mt-1 text-[11px]">
              <span className="text-red-500 font-bold">• รอรับงาน: {stats.pendingTickets}</span>
              <span className="text-amber-500 font-bold">• กำลังทำ: {stats.activeRepairs}</span>
              {stats.criticalTickets > 0 && (
                <span className="bg-red-500 text-white text-[9px] px-1.5 py-0.2 rounded font-bold animate-pulse">
                  ด่วนวิกฤต {stats.criticalTickets}
                </span>
              )}
            </div>
          </div>

          <button 
            onClick={() => onNavigateToView('repair')}
            className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer pt-2 border-t border-gray-100 dark:border-zinc-700/50"
          >
            เปิดตารางคิวงานแจ้งซ่อม <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        {/* CARD 2: MACHINE AVAILABILITY & HEALTH */}
        <div className="bg-white dark:bg-zinc-800 p-4 rounded-lg shadow-sm border border-gray-150 dark:border-zinc-700 flex flex-col justify-between hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-500 dark:text-zinc-400 uppercase tracking-wide">
              ความพร้อมเครื่องจักร (OEE)
            </span>
            <div className="p-2 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-500 rounded-lg">
              <Cpu className="h-5 w-5" />
            </div>
          </div>

          <div className="my-2">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                {stats.availabilityRate}%
              </span>
              <span className="text-xs text-gray-500 dark:text-zinc-400">พร้อมทำงาน</span>
            </div>
            <div className="text-[11px] text-gray-600 dark:text-zinc-300 mt-1 flex flex-wrap gap-2">
              <span>ใช้งานได้: <strong className="text-emerald-600">{stats.operationalMachines}</strong></span>
              <span>กำลังซ่อม: <strong className="text-amber-500">{stats.repairingMachines}</strong></span>
              <span>จอดเสีย: <strong className="text-red-500">{stats.breakdownMachines}</strong></span>
            </div>
          </div>

          <button 
            onClick={() => onNavigateToView('machines')}
            className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer pt-2 border-t border-gray-100 dark:border-zinc-700/50"
          >
            ดูทะเบียนเครื่องจักรทั้งหมด ({stats.totalMachines}) <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        {/* CARD 3: MTTR (MEAN TIME TO REPAIR) */}
        <div className="bg-white dark:bg-zinc-800 p-4 rounded-lg shadow-sm border border-gray-150 dark:border-zinc-700 flex flex-col justify-between hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-500 dark:text-zinc-400 uppercase tracking-wide">
              เวลาเฉลี่ยซ่อมแซม (MTTR)
            </span>
            <div className="p-2 bg-blue-50 dark:bg-blue-950/30 text-blue-500 rounded-lg">
              <Clock className="h-5 w-5" />
            </div>
          </div>

          <div className="my-2">
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-bold font-mono text-gray-900 dark:text-white">
                {stats.mttr}
              </span>
              <span className="text-xs text-gray-500 dark:text-zinc-400">ชั่วโมง / ครั้ง</span>
            </div>
            <p className="text-[11px] text-gray-500 dark:text-zinc-400 mt-1 truncate">
              คำนวณจากใบสั่งซ่อมที่ปิดงานเสร็จสิ้น ({stats.completedRepairs} ใบงาน)
            </p>
          </div>

          <button 
            onClick={() => onNavigateToView('reports')}
            className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer pt-2 border-t border-gray-100 dark:border-zinc-700/50"
          >
            รายงานเชิงลึก MTTR / MTBF <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        {/* CARD 4: TOTAL MAINTENANCE & SPARE COST */}
        <div className="bg-white dark:bg-zinc-800 p-4 rounded-lg shadow-sm border border-gray-150 dark:border-zinc-700 flex flex-col justify-between hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-gray-500 dark:text-zinc-400 uppercase tracking-wide">
              ค่าใช้จ่ายซ่อมแซมสะสม
            </span>
            <div className="p-2 bg-purple-50 dark:bg-purple-950/30 text-purple-500 rounded-lg">
              <DollarSign className="h-5 w-5" />
            </div>
          </div>

          <div className="my-2">
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold font-mono text-purple-600 dark:text-purple-400">
                ฿{stats.grandTotalMaintenanceCost.toLocaleString()}
              </span>
            </div>
            <div className="text-[11px] text-gray-500 dark:text-zinc-400 mt-1 flex justify-between">
              <span>ค่าอะไหล่: ฿{stats.totalSparesCost.toLocaleString()}</span>
              <span>ค่าแรง/อื่น: ฿{stats.totalLaborAndOtherCost.toLocaleString()}</span>
            </div>
          </div>

          <button 
            onClick={() => onNavigateToView('spareparts')}
            className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer pt-2 border-t border-gray-100 dark:border-zinc-700/50"
          >
            ตรวจสอบคลังอะไหล่สำรอง <ArrowRight className="h-3 w-3" />
          </button>
        </div>

      </div>

      {/* TOP BREAKDOWN ALERT BANNER */}
      {stats.topCount > 0 && (
        <div className="p-3 bg-gradient-to-r from-orange-950/40 via-zinc-900 to-amber-950/30 border border-orange-500/30 rounded-lg flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-orange-400 animate-bounce" />
            <span className="text-zinc-300">เครื่องจักรที่พบประวัติแจ้งซ่อมบ่อยที่สุด:</span>
            <strong className="text-orange-300 font-mono">{stats.topMachineDisplay}</strong>
            <span className="bg-orange-500/20 text-orange-300 border border-orange-500/30 px-2 py-0.2 rounded font-mono font-bold text-[10px]">
              {stats.topCount} ครั้ง
            </span>
          </div>
          <button
            onClick={() => onNavigateToView('pm')}
            className="text-blue-400 hover:text-blue-300 font-bold flex items-center gap-1 hover:underline cursor-pointer"
          >
            ตั้งแผน PM เชิงป้องกัน <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* 4 DYNAMIC RECHARTS VISUALIZATION GRIDS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" id="dashboard-charts-grid">
        
        {/* CHART 1: Real Ticket Status Breakdown (Pie) */}
        <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-sm border border-gray-150 dark:border-zinc-700 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2 mb-3 border-b border-gray-100 dark:border-zinc-700/60">
            <h4 className="font-bold text-sm text-gray-800 dark:text-zinc-100 flex items-center gap-2">
              <span>📊 สัดส่วนสถานะงานแจ้งซ่อมบำรุง (Ticket Distribution)</span>
            </h4>
            <span className="text-[10px] font-mono text-zinc-400">{repairRequests.length} รายการ</span>
          </div>

          <div className="h-60 w-full">
            {pieData.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-gray-400 text-xs">
                <ShieldCheck className="h-8 w-8 text-emerald-400 mb-1" />
                <span>ไม่มีใบงานค้างในระบบ ทุกเครื่องจักรทำงานปกติ</span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => [`${value} ใบงาน`, 'จำนวน']} />
                  <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '11px', fontFamily: 'sans-serif' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* CHART 2: Dynamic Monthly Repair Costs (Bar) */}
        <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-sm border border-gray-150 dark:border-zinc-700 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2 mb-3 border-b border-gray-100 dark:border-zinc-700/60">
            <h4 className="font-bold text-sm text-gray-800 dark:text-zinc-100 flex items-center gap-2">
              <span>💸 แนวโน้มค่าใช้จ่ายอะไหล่และงานซ่อมจริง (บาท)</span>
            </h4>
            <span className="text-[10px] font-mono text-purple-400 font-bold">รวม ฿{stats.grandTotalMaintenanceCost.toLocaleString()}</span>
          </div>

          <div className="h-60 w-full text-[11px] font-sans">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyExpenseData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip formatter={(v) => [`฿${Number(v).toLocaleString()}`, '']} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar name="ค่าอะไหล่" dataKey="spares" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar name="ค่าแรง/อื่น" dataKey="other" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* CHART 3: Real Downtime Trend per Work Order (Area/Line) */}
        <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-sm border border-gray-150 dark:border-zinc-700 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2 mb-3 border-b border-gray-100 dark:border-zinc-700/60">
            <h4 className="font-bold text-sm text-gray-800 dark:text-zinc-100 flex items-center gap-2">
              <span>📉 ประวัติ Downtime ในแต่ละรอบงานซ่อม (ชั่วโมง)</span>
            </h4>
            <span className="text-[10px] font-mono text-zinc-400">MTTR: {stats.mttr} ชม.</span>
          </div>

          <div className="h-60 w-full text-[11px] font-mono">
            {downtimeTrendData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-gray-400 text-xs">
                ไม่มีประวัติงานซ่อมบำรุง
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={downtimeTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                  <XAxis dataKey="label" />
                  <YAxis />
                  <Tooltip formatter={(v) => [`${v} ชั่วโมง`, 'Downtime']} />
                  <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'sans-serif' }} />
                  <Area 
                    name="ระยะเวลาซ่อม (ชม.)" 
                    type="monotone" 
                    dataKey="hours" 
                    stroke="#f43f5e" 
                    fill="#f43f5e" 
                    fillOpacity={0.15}
                    strokeWidth={2.5} 
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* CHART 4: Top Breakdown Machines Ranking (Horizontal Bar) */}
        <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-sm border border-gray-150 dark:border-zinc-700 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2 mb-3 border-b border-gray-100 dark:border-zinc-700/60">
            <h4 className="font-bold text-sm text-gray-800 dark:text-zinc-100 flex items-center gap-2">
              <span>⚙️ อันดับเครื่องจักรที่ชำรุดสูงสุด (Top Breakdowns)</span>
            </h4>
            <span className="text-[10px] font-mono text-zinc-400">5 อันดับแรก</span>
          </div>

          <div className="h-60 w-full text-[11px] font-sans">
            {topMachinesData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-gray-400 text-xs">
                ไม่มีประวัติเครื่องจักรเสียหาย
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart layout="vertical" data={topMachinesData} margin={{ top: 5, right: 15, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.3} />
                  <XAxis type="number" />
                  <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(v) => [`${v} ครั้ง`, 'จำนวนครั้งแจ้งซ่อม']} />
                  <Bar name="จำนวนครั้งเสีย" dataKey="count" fill="#ef4444" radius={[0, 4, 4, 0]} barSize={14} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

      </div>

      {/* BOTTOM SECTION: RECENT LIVE REPAIR TICKETS & LOW STOCK SPARES WIDGET */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* RECENT REPAIR REQUESTS TABLE (2 COLS) */}
        <div className="lg:col-span-2 bg-white dark:bg-zinc-800 rounded-lg shadow-sm border border-gray-150 dark:border-zinc-700 overflow-hidden">
          <div className="p-3.5 border-b border-gray-100 dark:border-zinc-700 bg-gray-50/70 dark:bg-zinc-800/40 flex items-center justify-between">
            <h4 className="font-bold text-sm text-gray-800 dark:text-zinc-100 flex items-center gap-2">
              <Activity className="h-4 w-4 text-blue-500" /> 
              รายการแจ้งซ่อมล่าสุด (Live Repair Stream)
            </h4>
            <button 
              onClick={() => onNavigateToView('repair')}
              className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              ดูทั้งหมด ({repairRequests.length}) <ChevronRight className="h-3 w-3" />
            </button>
          </div>

          <div className="divide-y divide-gray-100 dark:divide-zinc-700/60 text-xs">
            {recentTickets.length === 0 ? (
              <div className="p-6 text-center text-gray-400">
                ยังไม่มีข้อมูลงานแจ้งซ่อมในระบบ Firebase Cloud Firestore
              </div>
            ) : (
              recentTickets.map(req => {
                const machine = machines.find(m => m.id === req.machineId);
                const isPending = req.status === 'รอรับงาน';
                const isInProgress = req.status === 'กำลังดำเนินการ';

                return (
                  <div key={req.id} className="p-3 hover:bg-gray-50/60 dark:hover:bg-zinc-700/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 transition">
                    <div className="flex items-start gap-2.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono shrink-0 mt-0.5 ${
                        req.priority === 'Critical' ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300' :
                        req.priority === 'High' ? 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300' :
                        'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      }`}>
                        {req.priority}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-gray-900 dark:text-zinc-100">{req.id}</span>
                          <span className="text-gray-400">•</span>
                          <span className="font-semibold text-gray-800 dark:text-zinc-200">
                            {machine ? machine.name : req.machineId}
                          </span>
                        </div>
                        <p className="text-gray-500 dark:text-zinc-400 text-[11px] mt-0.5 line-clamp-1">
                          อาการ: {req.symptom} (ผู้แจ้ง: {req.requesterName})
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isPending ? 'bg-red-50 text-red-600 border border-red-200 dark:bg-red-950/40 dark:border-red-800' :
                        isInProgress ? 'bg-amber-50 text-amber-600 border border-amber-200 dark:bg-amber-950/40 dark:border-amber-800' :
                        'bg-emerald-50 text-emerald-600 border border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800'
                      }`}>
                        {req.status}
                      </span>

                      <button
                        onClick={() => onNavigateToWorkOrderWithReq(req.id)}
                        className="p-1 px-2 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded font-medium text-[11px] flex items-center gap-1 transition cursor-pointer"
                        title="เปิดหรือออกใบสั่งซ่อมบำรุง (WO)"
                      >
                        <span>เปิด WO</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* LOW STOCK SPARE PARTS ALERT WIDGET (1 COL) */}
        <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-sm border border-gray-150 dark:border-zinc-700 overflow-hidden flex flex-col justify-between">
          <div>
            <div className="p-3.5 border-b border-gray-100 dark:border-zinc-700 bg-gray-50/70 dark:bg-zinc-800/40 flex items-center justify-between">
              <h4 className="font-bold text-sm text-gray-800 dark:text-zinc-100 flex items-center gap-2">
                <Package className="h-4 w-4 text-purple-500" />
                อะไหล่ต่ำกว่าจุดสั่งซื้อ (Low Stock)
              </h4>
              <span className="bg-purple-100 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 text-[10px] px-2 py-0.2 rounded-full font-mono font-bold">
                {stats.lowStockParts.length} รายการ
              </span>
            </div>

            <div className="p-3 divide-y divide-gray-100 dark:divide-zinc-700/60 text-xs">
              {stats.lowStockParts.length === 0 ? (
                <div className="p-4 text-center text-gray-400 text-xs flex flex-col items-center gap-1">
                  <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                  <span>สต็อกอะไหล่ทุกรายการเพียงพอ</span>
                </div>
              ) : (
                stats.lowStockParts.slice(0, 5).map(part => (
                  <div key={part.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between">
                    <div>
                      <span className="font-mono text-[10px] text-gray-400 block">{part.id}</span>
                      <span className="font-medium text-gray-900 dark:text-zinc-100">{part.name}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-red-500 font-bold font-mono block">
                        {part.quantity} / Min {part.minQuantity} {part.unit}
                      </span>
                      <span className="text-[10px] text-gray-400 font-mono">฿{part.unitPrice.toLocaleString()}/{part.unit}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="p-3 border-t border-gray-100 dark:border-zinc-700/50 bg-gray-50/50 dark:bg-zinc-800/30">
            <button
              onClick={() => onNavigateToView('spareparts')}
              className="w-full py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 dark:bg-zinc-700 dark:hover:bg-zinc-600 rounded text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Package className="h-3.5 w-3.5" />
              <span>เข้าสู่คลังอะไหล่สำรอง</span>
            </button>
          </div>
        </div>

      </div>

    </div>
  );
}
