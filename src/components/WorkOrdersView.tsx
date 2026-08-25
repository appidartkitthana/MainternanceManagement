/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { WorkOrder, RepairRequest, Machine, SparePart, SpareTransaction, UserRole } from '../types';
import { 
  Wrench, 
  Plus, 
  CheckCircle2, 
  Search, 
  ArrowRightLeft, 
  ShieldAlert, 
  Laptop, 
  Trash2,
  FileText,
  Clock,
  DollarSign,
  Package,
  Send,
  Eye,
  Check
} from 'lucide-react';
import { CMMSNotificationEvent } from '../lib/notificationService';
import { TelegramNotificationData } from '../lib/telegramNotification';

interface WorkOrdersViewProps {
  workOrders: WorkOrder[];
  setWorkOrders: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  requests: RepairRequest[];
  setRequests: React.Dispatch<React.SetStateAction<RepairRequest[]>>;
  machines: Machine[];
  setMachines: React.Dispatch<React.SetStateAction<Machine[]>>;
  spareParts: SparePart[];
  setSpareParts: React.Dispatch<React.SetStateAction<SparePart[]>>;
  addAuditLog: (action: string, details: string) => void;
  triggerNotification: (title: string, message: string, type: 'info' | 'warning' | 'danger' | 'success') => void;
  triggerLineAlert?: (eventType: 'breakdown' | 'work_order_assign' | 'work_order_complete' | 'pm_done' | 'general', data: any) => void;
  onDispatchNotification?: (eventType: CMMSNotificationEvent, data: TelegramNotificationData) => void;
  currentUserRole: UserRole;
  currentUserName: string;
  autoSelectRequestId?: string;
  clearAutoSelectRequest?: () => void;
  setTransactions: React.Dispatch<React.SetStateAction<SpareTransaction[]>>;
  transactions: SpareTransaction[];
}

export default function WorkOrdersView({
  workOrders,
  setWorkOrders,
  requests,
  setRequests,
  machines,
  setMachines,
  spareParts,
  setSpareParts,
  addAuditLog,
  triggerNotification,
  triggerLineAlert,
  onDispatchNotification,
  currentUserRole,
  currentUserName,
  autoSelectRequestId,
  clearAutoSelectRequest,
  setTransactions,
  transactions
}: WorkOrdersViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedResultFilter, setSelectedResultFilter] = useState('');
  
  // Create Form State
  const [showAddModal, setShowAddModal] = useState(!!autoSelectRequestId);
  const [targetReqId, setTargetReqId] = useState(autoSelectRequestId || 'REQ-2026-0005');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [startTime, setStartTime] = useState('09:00');
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [endTime, setEndTime] = useState('11:30');
  
  const [symptomDiagnosed, setSymptomDiagnosed] = useState('');
  const [causeAnalysis, setCauseAnalysis] = useState('');
  const [solutionDetails, setSolutionDetails] = useState('');
  const [repairResult, setRepairResult] = useState<'กลับมาใช้งานได้ปกติ' | 'ใช้งานได้ชั่วคราว' | 'ต้องรอสั่งอะไหล่' | 'ซ่อมไม่ได้/ส่งเคลม'>('กลับมาใช้งานได้ปกติ');
  const [otherCost, setOtherCost] = useState(0);

  // Spares allocation state inside modal
  const [allocatedParts, setAllocatedParts] = useState<{ partId: string; quantity: number; unitPrice: number }[]>([]);
  const [tempPartId, setTempPartId] = useState('');
  const [tempPartQty, setTempPartQty] = useState(1);

  // View Modal
  const [viewWO, setViewWO] = useState<WorkOrder | null>(null);

  const filteredOrders = workOrders.filter(wo => {
    const matchSearch = wo.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      wo.requestId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      wo.symptomDiagnosed.toLowerCase().includes(searchTerm.toLowerCase()) ||
      wo.repairResult.toLowerCase().includes(searchTerm.toLowerCase()) ||
      wo.technicianTeam.some(t => t.toLowerCase().includes(searchTerm.toLowerCase()));
    
    const matchResult = selectedResultFilter ? wo.repairResult === selectedResultFilter : true;
    return matchSearch && matchResult;
  });

  const handleAddPartTemp = () => {
    if (!tempPartId || tempPartQty <= 0) return;
    const partObj = spareParts.find(p => p.id === tempPartId);
    if (!partObj) return;

    // Check inventory ceiling
    if (partObj.quantity < tempPartQty) {
      alert(`พัสดุในคลังมีจำกัด! มีเพียง ${partObj.quantity} ${partObj.unit} เท่านั้น`);
      return;
    }

    setAllocatedParts(prev => {
      const exists = prev.find(p => p.partId === tempPartId);
      if (exists) {
        return prev.map(p => p.partId === tempPartId ? { ...p, quantity: p.quantity + tempPartQty } : p);
      }
      return [...prev, { partId: tempPartId, quantity: tempPartQty, unitPrice: partObj.unitPrice }];
    });
    setTempPartQty(1);
  };

  const handleRemovePartTemp = (pid: string) => {
    setAllocatedParts(prev => prev.filter(p => p.partId !== pid));
  };

  // EVENT 5: ปิดงานซ่อม (Close Work Order)
  const handleCreateWorkOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetReqId) return;

    if (currentUserRole === 'User') {
      alert('เฉพาะช่างเทคนิค ซูเปอร์ไวเซอร์ และแอดมินเท่านั้นที่จะได้รับอนุญาตให้ส่งมอบใบปิดงานซ่อม!');
      return;
    }

    // 1. Calculate repair time (difference in decimal hours)
    const st = new Date(`${startDate}T${startTime}`);
    const en = new Date(`${endDate}T${endTime}`);
    const timeDiffMs = en.getTime() - st.getTime();
    const manHours = Math.max(0.5, Math.round((timeDiffMs / (1000 * 60 * 60)) * 100) / 100);

    // 2. Sum up spare cost
    const totalSpareCost = allocatedParts.reduce((sum, p) => sum + (p.quantity * p.unitPrice), 0);
    const totalCost = totalSpareCost + otherCost;

    const nextId = `WO-2026-${String(workOrders.length + 1).padStart(4, '0')}`;

    const newWO: WorkOrder = {
      id: nextId,
      requestId: targetReqId,
      startDate,
      startTime,
      endDate,
      endTime,
      responsibleTechId: 'U003',
      technicianTeam: [currentUserName],
      symptomDiagnosed,
      causeAnalysis,
      solutionDetails,
      repairResult,
      usedSpareParts: allocatedParts,
      manHours,
      totalSpareCost,
      otherCost,
      statusDetailed: 'ปิดงาน'
    };

    // 3. Subtract stock and log transactions for each allocated part
    setSpareParts(prev => prev.map(p => {
      const matchAllocated = allocatedParts.find(ap => ap.partId === p.id);
      if (matchAllocated) {
        const nextStockQty = Math.max(0, p.quantity - matchAllocated.quantity);
        
        // Push transactions
        const txId = `TX-${String(transactions.length + 1).padStart(4, '0')}`;
        const newTx: SpareTransaction = {
          id: txId,
          partId: p.id,
          transactionType: 'OUT',
          quantity: matchAllocated.quantity,
          date: startDate,
          referenceNo: nextId,
          recordedBy: currentUserName,
          remarks: `บำรุงรักษาหน้างานใบสั่ง ${nextId}`
        };
        setTransactions(prevTx => [newTx, ...prevTx]);

        return { ...p, quantity: nextStockQty };
      }
      return p;
    }));

    // 4. Update the parent repair request's status based on repairResult
    let mappedReqStatus: any = 'เสร็จสิ้น';
    let machineStatus: any = 'Operational';

    if (repairResult === 'กลับมาใช้งานได้ปกติ') {
      mappedReqStatus = 'เสร็จสิ้น';
      machineStatus = 'Operational';
    } else if (repairResult === 'ใช้งานได้ชั่วคราว') {
      mappedReqStatus = 'เสร็จสิ้น';
      machineStatus = 'Operational';
    } else if (repairResult === 'ต้องรอสั่งอะไหล่') {
      mappedReqStatus = 'กำลังดำเนินการ';
      machineStatus = 'Repairing';
    } else if (repairResult === 'ซ่อมไม่ได้/ส่งเคลม') {
      mappedReqStatus = 'เสร็จสิ้น';
      machineStatus = 'Decommissioned';
    }

    setRequests(prev => prev.map(r => r.id === targetReqId ? { 
      ...r, 
      status: mappedReqStatus, 
      statusDetailed: repairResult === 'ต้องรอสั่งอะไหล่' ? 'รออะไหล่' : 'ปิดงาน' 
    } : r));

    // Update the associated machine state
    const matchedReq = requests.find(r => r.id === targetReqId);
    let machineName = targetReqId;
    let machineCode: string | undefined = undefined;
    let location: string | undefined = undefined;

    if (matchedReq) {
      const machine = machines.find(m => m.id === matchedReq.machineId);
      if (machine) {
        machineName = machine.name;
        machineCode = machine.id;
        location = machine.location;
      }
      setMachines(prevMac => prevMac.map(m => m.id === matchedReq.machineId ? { ...m, status: machineStatus } : m));
    }

    setWorkOrders(prev => [newWO, ...prev]);

    // Build spare parts list summary for Telegram
    const sparePartsSummaryList = allocatedParts.map(ap => {
      const pObj = spareParts.find(p => p.id === ap.partId);
      return {
        name: pObj?.name || ap.partId,
        quantity: ap.quantity,
        unit: pObj?.unit || 'ชิ้น',
        totalPrice: ap.quantity * ap.unitPrice
      };
    });

    // 5. Dispatch Telegram & Multi-channel Notification
    if (onDispatchNotification) {
      onDispatchNotification('work_order_closed', {
        orderNo: nextId,
        requestId: targetReqId,
        machineName,
        machineCode,
        location,
        symptom: symptomDiagnosed || matchedReq?.symptom || 'N/A',
        cause: causeAnalysis,
        actionTaken: solutionDetails,
        repairResult,
        technician: currentUserName,
        startTime: `${startDate} ${startTime}`,
        endTime: `${endDate} ${endTime}`,
        manHours,
        totalSpareCost,
        otherCost,
        totalCost,
        sparePartsList: sparePartsSummaryList,
        machineStatus: machineStatus === 'Operational' ? 'พร้อมใช้งานปกติ' : machineStatus === 'Repairing' ? 'รอซ่อมต่อ' : 'ปลดระวาง',
        dateTime: `${endDate} ${endTime}`
      });
    } else if (triggerLineAlert) {
      triggerLineAlert('work_order_complete', {
        title: `ปิดงานซ่อมบำรุงเรียบร้อยแล้ว [${nextId}]`,
        orderNo: nextId,
        machineName,
        machineCode,
        location,
        actionTaken: solutionDetails || 'แก้ไขปัญหาเรียบร้อย',
        technician: currentUserName,
        totalCost,
        manHours,
        notes: `สาเหตุ: ${causeAnalysis || 'N/A'}\nผลการซ่อม: ${repairResult}`,
        imageUrl: matchedReq?.attachmentUrl || undefined,
        dateTime: `${endDate} ${endTime}`
      });
    }

    addAuditLog('Create Work Order', `Completed Work Order Sheet ${nextId} linking ${targetReqId}. Spent: ฿${totalCost.toLocaleString()}`);
    triggerNotification('ปิดใบงานซ่อมบำรุงแล้ว', `เสร็จสมบูรณ์รหัสงาน ${nextId} ส่งสรุปค่าใช้จ่ายและเวลาไปยังกลุ่ม Telegram แล้ว`, 'success');
    
    // Reset Form
    setSymptomDiagnosed('');
    setCauseAnalysis('');
    setSolutionDetails('');
    setAllocatedParts([]);
    setOtherCost(0);
    setShowAddModal(false);

    if (clearAutoSelectRequest) {
      clearAutoSelectRequest();
    }
  };

  return (
    <div className="space-y-6 font-sans text-xs" id="work-orders-main">
      {/* Action Header bar */}
      <div className="flex flex-wrap justify-between items-center bg-white dark:bg-zinc-800 p-4 rounded-md shadow-xs border border-gray-200 dark:border-zinc-700 gap-4">
        <div className="flex items-center gap-2">
          <Wrench className="h-5 w-5 text-blue-500" />
          <h3 className="text-sm font-bold text-gray-800 dark:text-zinc-100">
            ใบงานซ่อมบำรุงและปิดงาน (Maintenance Work Orders)
          </h3>
          <span className="bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300 text-xs px-2.5 py-0.5 rounded font-mono font-bold">
            {workOrders.length} ใบงาน
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-56">
            <input
              type="text"
              placeholder="ค้นหารหัสใบงาน หรือช่าง..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs rounded border border-gray-300 dark:border-zinc-600 bg-gray-50 dark:bg-zinc-900 p-2 pl-8 text-gray-900 dark:text-zinc-100 outline-none"
            />
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-3 text-gray-400" />
          </div>

          <select
            value={selectedResultFilter}
            onChange={(e) => setSelectedResultFilter(e.target.value)}
            className="rounded border border-gray-300 dark:border-zinc-600 bg-gray-50 dark:bg-zinc-900 p-2 text-xs text-gray-900 dark:text-zinc-100 outline-none"
          >
            <option value="">ผลการซ่อมทั้งหมด</option>
            <option value="กลับมาใช้งานได้ปกติ">🟢 กลับมาใช้งานได้ปกติ</option>
            <option value="ใช้งานได้ชั่วคราว">🟡 ใช้งานได้ชั่วคราว</option>
            <option value="ต้องรอสั่งอะไหล่">🟠 ต้องรอสั่งอะไหล่</option>
            <option value="ซ่อมไม่ได้/ส่งเคลม">🔴 ซ่อมไม่ได้/ส่งเคลม</option>
          </select>

          {currentUserRole !== 'User' && (
            <button
              onClick={() => {
                setTargetReqId(autoSelectRequestId || (requests.find(r => r.status !== 'เสร็จสิ้น')?.id || 'REQ-2026-0001'));
                setShowAddModal(true);
              }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="h-4 w-4" />
              <span>บันทึกปิดใบงานซ่อม (WO)</span>
            </button>
          )}
        </div>
      </div>

      {autoSelectRequestId && (
        <div className="p-3 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 text-xs rounded-lg border border-blue-200 dark:border-blue-800 flex justify-between items-center animate-pulse">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-blue-600" />
            คุณนำข้อมูลเชื่อมโยงมาจากใบแจ้งซ่อม: <strong className="font-mono font-bold">{autoSelectRequestId}</strong>
          </span>
          <button 
            onClick={() => {
              if (clearAutoSelectRequest) clearAutoSelectRequest();
            }}
            className="font-bold underline text-xs cursor-pointer hover:text-blue-950"
          >
            ล้างการเชื่อมโยง
          </button>
        </div>
      )}

      {/* Main WO Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {filteredOrders.length === 0 ? (
          <div className="col-span-full py-12 text-center text-gray-400 bg-white dark:bg-zinc-800 rounded-lg border border-gray-200 dark:border-zinc-700">
            ไม่พบใบงานซ่อมบำรุงตามเงื่อนไข
          </div>
        ) : (
          filteredOrders.map(wo => {
            const reqObj = requests.find(r => r.id === wo.requestId);
            const macObj = reqObj ? machines.find(m => m.id === reqObj.machineId) : null;
            const sumCost = (wo.totalSpareCost || 0) + (wo.otherCost || 0);

            return (
              <div
                key={wo.id}
                className="bg-white dark:bg-zinc-800 rounded-lg border border-gray-200 dark:border-zinc-700 overflow-hidden shadow-xs flex flex-col justify-between"
              >
                <div className="p-3.5 border-b border-gray-150 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-850 flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-blue-500" />
                    <div>
                      <span className="font-mono text-xs font-bold text-gray-900 dark:text-zinc-100">{wo.id}</span>
                      <span className="text-[11px] text-gray-500 dark:text-zinc-400 ml-2 font-mono">
                        (Ref: {wo.requestId})
                      </span>
                    </div>
                  </div>

                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    wo.repairResult === 'กลับมาใช้งานได้ปกติ' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' :
                    wo.repairResult === 'ใช้งานได้ชั่วคราว' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300' :
                    'bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                  }`}>
                    {wo.repairResult}
                  </span>
                </div>

                <div className="p-4 space-y-3 text-xs text-gray-600 dark:text-zinc-300">
                  {/* Machine & Team */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-gray-50 dark:bg-zinc-900/60 p-2.5 rounded border border-gray-150 dark:border-zinc-700">
                      <span className="text-gray-400 block text-[10px]">เครื่องจักร:</span>
                      <strong className="text-gray-900 dark:text-zinc-100 block truncate">
                        {macObj ? `${macObj.name} (${macObj.id})` : `เครื่อง ${reqObj?.machineId || '-'}`}
                      </strong>
                      <span className="text-[10px] text-gray-500 dark:text-zinc-400 block mt-0.5">
                        📍 {macObj?.location || 'ตึกโรงงาน'}
                      </span>
                    </div>

                    <div className="bg-gray-50 dark:bg-zinc-900/60 p-2.5 rounded border border-gray-150 dark:border-zinc-700">
                      <span className="text-gray-400 block text-[10px]">ช่างผู้ดำเนินงาน:</span>
                      <strong className="text-emerald-700 dark:text-emerald-400 block truncate">
                        {wo.technicianTeam.join(', ')}
                      </strong>
                      <span className="text-[10px] text-gray-500 dark:text-zinc-400 block mt-0.5 flex items-center gap-1">
                        <Clock className="h-3 w-3" /> เวลาซ่อม: <b>{wo.manHours} ชม.</b>
                      </span>
                    </div>
                  </div>

                  {/* Cause & Solution */}
                  <div className="space-y-1.5 border-t border-gray-150 dark:border-zinc-700 pt-2.5">
                    <div>
                      <span className="text-gray-400 font-bold block text-[10px]">🔎 สาเหตุความเสียหาย:</span>
                      <p className="text-gray-800 dark:text-zinc-200 mt-0.5">{wo.causeAnalysis || '-'}</p>
                    </div>
                    <div>
                      <span className="text-gray-400 font-bold block text-[10px]">🛠️ วิธีการแก้ไข:</span>
                      <p className="text-gray-800 dark:text-zinc-200 mt-0.5">{wo.solutionDetails || '-'}</p>
                    </div>
                  </div>

                  {/* Spares used */}
                  {wo.usedSpareParts && wo.usedSpareParts.length > 0 && (
                    <div className="border-t border-gray-150 dark:border-zinc-700 pt-2">
                      <span className="text-gray-400 block text-[10px] mb-1 font-bold">📦 รายการอะไหล่ที่เบิกใช้:</span>
                      <div className="flex flex-wrap gap-1.5">
                        {wo.usedSpareParts.map((sp, idx) => {
                          const partObj = spareParts.find(p => p.id === sp.partId);
                          return (
                            <span key={idx} className="bg-gray-100 dark:bg-zinc-700 text-gray-800 dark:text-zinc-200 px-2 py-0.5 rounded text-[10px]">
                              {partObj?.name || sp.partId} × {sp.quantity} (฿{(sp.quantity * sp.unitPrice).toLocaleString()})
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Cost & Timeline */}
                <div className="p-3 border-t border-gray-150 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-850 flex justify-between items-center text-xs">
                  <span className="text-[10px] text-gray-500 dark:text-zinc-400">
                    🕒 {wo.startDate} {wo.startTime} - {wo.endTime}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-gray-500 dark:text-zinc-400">ค่าใช้จ่ายรวม:</span>
                    <strong className="text-emerald-600 dark:text-emerald-400 font-mono text-sm">
                      ฿{sumCost.toLocaleString('th-TH')}
                    </strong>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal: ปิดใบงานซ่อม */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/65 flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white dark:bg-zinc-800 rounded-lg shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto border border-gray-200 dark:border-zinc-700">
            <div className="p-4 border-b border-gray-150 dark:border-zinc-700 flex justify-between items-center bg-gray-50 dark:bg-zinc-850 sticky top-0 z-10">
              <h4 className="font-bold text-gray-800 dark:text-zinc-100 text-sm flex items-center gap-2">
                <CheckCircle2 className="h-4.5 w-4.5 text-emerald-500" />
                บันทึกปิดใบงานซ่อมและคำนวณค่าใช้จ่าย (Work Order Closing)
              </h4>
              <button 
                onClick={() => {
                  setShowAddModal(false);
                  if (clearAutoSelectRequest) clearAutoSelectRequest();
                }} 
                className="text-gray-400 hover:text-black dark:hover:text-white font-bold text-lg cursor-pointer"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleCreateWorkOrder} className="p-5 space-y-3.5 text-xs text-gray-700 dark:text-zinc-300">
              
              <div>
                <label className="block font-bold mb-1">เลือกอ้างอิงใบแจ้งซ่อม <span className="text-red-500">*</span></label>
                <select
                  required
                  value={targetReqId}
                  onChange={(e) => setTargetReqId(e.target.value)}
                  className="w-full rounded border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2 font-bold text-gray-800 dark:text-zinc-200 outline-none"
                >
                  <option value="">-- กรุณาเลือกใบแจ้งซ่อม --</option>
                  {requests
                    .filter(r => r.status !== 'เสร็จสิ้น' || r.id === autoSelectRequestId)
                    .map(r => (
                      <option key={r.id} value={r.id}>{r.id} - {r.symptom.slice(0, 40)}... ({r.machineId})</option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block font-bold mb-1">วันที่เริ่ม</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded border border-gray-300 dark:border-zinc-600 p-1.5 bg-white dark:bg-zinc-900 text-gray-800 dark:text-zinc-200 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">เวลาเริ่ม</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full rounded border border-gray-300 dark:border-zinc-600 p-1.5 bg-white dark:bg-zinc-900 text-gray-800 dark:text-zinc-200 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">วันที่เสร็จ</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded border border-gray-300 dark:border-zinc-600 p-1.5 bg-white dark:bg-zinc-900 text-gray-800 dark:text-zinc-200 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">เวลาเสร็จ</label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded border border-gray-300 dark:border-zinc-600 p-1.5 bg-white dark:bg-zinc-900 text-gray-800 dark:text-zinc-200 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">อาการเสียที่ตรวจพบจริง <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  required
                  value={symptomDiagnosed}
                  onChange={(e) => setSymptomDiagnosed(e.target.value)}
                  placeholder="เช่น มอเตอร์ไหม้เกรียมรอบพันขดลวดเนื่องจากขาดสารหล่อลื่น"
                  className="w-full rounded border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2 text-gray-800 dark:text-zinc-200 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">วิเคราะห์สาเหตุที่ชำรุด <span className="text-red-500">*</span></label>
                  <textarea
                    required
                    rows={2}
                    value={causeAnalysis}
                    onChange={(e) => setCauseAnalysis(e.target.value)}
                    placeholder="เช่น ตะกรันและฝุ่นผงเกร็ดโลหะอุดตันช่องระบายอากาศ"
                    className="w-full rounded border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2 text-gray-800 dark:text-zinc-200 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold mb-1">วิธีการแก้ไขของช่าง <span className="text-red-500">*</span></label>
                  <textarea
                    required
                    rows={2}
                    value={solutionDetails}
                    onChange={(e) => setSolutionDetails(e.target.value)}
                    placeholder="เช่น ดำเนินการรื้อพัดลม ขัดทำความสะอาด และเปลี่ยนซีลใหม่"
                    className="w-full rounded border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 p-2 text-gray-800 dark:text-zinc-200 outline-none"
                  />
                </div>
              </div>

              {/* Dynamic Spare Parts Section */}
              <div className="p-3 bg-gray-50 dark:bg-zinc-900 rounded-lg border border-gray-200 dark:border-zinc-700 space-y-2">
                <span className="font-bold text-[11px] text-gray-600 dark:text-zinc-300 block">
                  📦 เบิกอะไหล่และอุปกรณ์เปลี่ยน (ตัดสต็อกอัตโนมัติ):
                </span>
                
                <div className="flex gap-2 items-center">
                  <select
                    value={tempPartId}
                    onChange={(e) => setTempPartId(e.target.value)}
                    className="flex-1 rounded border border-gray-300 dark:border-zinc-600 p-2 bg-white dark:bg-zinc-800 text-gray-800 dark:text-zinc-200 outline-none"
                  >
                    <option value="">-- เลือกรายการอะไหล่ --</option>
                    {spareParts.map(p => (
                      <option key={p.id} value={p.id}>{p.name} (คงเหลือ: {p.quantity} {p.unit} - ฿{p.unitPrice})</option>
                    ))}
                  </select>

                  <input
                    type="number"
                    min={1}
                    value={tempPartQty}
                    onChange={(e) => setTempPartQty(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-16 rounded border border-gray-300 dark:border-zinc-600 p-2 text-center bg-white dark:bg-zinc-800 text-gray-800 dark:text-zinc-200 outline-none"
                  />

                  <button
                    type="button"
                    onClick={handleAddPartTemp}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded cursor-pointer"
                  >
                    + เพิ่ม
                  </button>
                </div>

                {allocatedParts.length > 0 && (
                  <div className="pt-2 border-t border-gray-200 dark:border-zinc-700 space-y-1">
                    {allocatedParts.map(p => {
                      const original = spareParts.find(o => o.id === p.partId);
                      return (
                        <div key={p.partId} className="flex justify-between items-center text-[11px] bg-white dark:bg-zinc-800 p-1.5 px-2.5 rounded border border-gray-200 dark:border-zinc-700">
                          <span>{original?.name} ({p.partId}) × <b>{p.quantity} {original?.unit}</b></span>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-emerald-600">฿{(p.quantity * p.unitPrice).toLocaleString()}</span>
                            <button 
                              type="button" 
                              onClick={() => handleRemovePartTemp(p.partId)}
                              className="text-red-500 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">ผลการซ่อมบำรุง <span className="text-red-500">*</span></label>
                  <select
                    value={repairResult}
                    onChange={(e) => setRepairResult(e.target.value as any)}
                    className="w-full rounded border border-gray-300 dark:border-zinc-600 p-2 font-bold bg-white dark:bg-zinc-900 text-gray-800 dark:text-zinc-200 outline-none"
                  >
                    <option value="กลับมาใช้งานได้ปกติ">🟢 กลับมาใช้งานได้ปกติ (เครื่องพร้อม)</option>
                    <option value="ใช้งานได้ชั่วคราว">🟡 ใช้งานได้ชั่วคราว (เฝ้าระวัง)</option>
                    <option value="ต้องรอสั่งอะไหล่">🟠 ต้องรอสั่งอะไหล่ (ยังไม่เสร็จ)</option>
                    <option value="ซ่อมไม่ได้/ส่งเคลม">🔴 ซ่อมไม่ได้ / ปลดระวาง</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold mb-1">ค่าใช้จ่ายอื่นๆ / ค่าบริการภายนอก (฿)</label>
                  <input
                    type="number"
                    min={0}
                    value={otherCost}
                    onChange={(e) => setOtherCost(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full rounded border border-gray-300 dark:border-zinc-600 p-2 bg-white dark:bg-zinc-900 text-gray-800 dark:text-zinc-200 outline-none"
                  />
                </div>
              </div>

              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 rounded border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-700 dark:text-emerald-300">
                📊 ระบบจะสรุปใบปิดงาน เวลาซ่อม รายการอะไหล่ และค่าใช้จ่ายทั้งหมด ส่งเข้ากลุ่ม <b>Telegram</b> ทันที
              </div>

              <div className="pt-3 border-t border-gray-150 dark:border-zinc-700 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    if (clearAutoSelectRequest) clearAutoSelectRequest();
                  }}
                  className="px-4 py-2 bg-gray-100 dark:bg-zinc-700 hover:bg-gray-200 rounded font-bold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Send className="h-4 w-4" /> บันทึกและส่งสรุปเข้า Telegram
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
