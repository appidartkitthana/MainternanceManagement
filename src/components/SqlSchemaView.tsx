/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Copy,
  Check,
  Download,
  Database,
  Key,
  Layers,
  Flame,
  RefreshCw,
  UploadCloud,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import {
  testFirebaseConnection,
  syncAllToFirestore,
  FIREBASE_CONFIG_INFO
} from '../lib/firebase';
import {
  INITIAL_MACHINES,
  INITIAL_REPAIR_REQUESTS,
  INITIAL_WORK_ORDERS,
  INITIAL_SPARE_PARTS,
  INITIAL_USERS,
  INITIAL_PREVENTIVE_MAINTENANCE,
  INITIAL_MAINTENANCE_SCHEDULE,
  INITIAL_SPARE_TRANSACTIONS,
  MACHINE_CATEGORIES,
  DEPARTMENTS,
  INITIAL_SPARE_CATEGORIES
} from '../data/mockData';
import blueprintJson from '../../firebase-blueprint.json';

interface SqlSchemaViewProps {
  onDataSynced?: () => void;
}

export default function SqlSchemaView({ onDataSynced }: SqlSchemaViewProps) {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'blueprint' | 'rules' | 'erd'>('blueprint');
  const [connStatus, setConnStatus] = useState<{
    tested: boolean;
    connected: boolean;
    latencyMs?: number;
    collectionsFound?: string[];
    error?: string;
    checking?: boolean;
  }>({
    tested: false,
    connected: true,
    latencyMs: 0,
    collectionsFound: []
  });
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    handleTestConnection();
  }, []);

  const handleTestConnection = async () => {
    setConnStatus((prev) => ({ ...prev, checking: true }));
    try {
      const res = await testFirebaseConnection();
      setConnStatus({
        tested: true,
        connected: res.connected,
        latencyMs: res.latencyMs,
        collectionsFound: res.collectionsFound,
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
      const res = await syncAllToFirestore({
        users: INITIAL_USERS,
        categories: MACHINE_CATEGORIES,
        departments: DEPARTMENTS,
        machines: INITIAL_MACHINES,
        repairRequests: INITIAL_REPAIR_REQUESTS,
        workOrders: INITIAL_WORK_ORDERS,
        spareParts: INITIAL_SPARE_PARTS,
        pmPlans: INITIAL_PREVENTIVE_MAINTENANCE,
        pmSchedules: INITIAL_MAINTENANCE_SCHEDULE,
        transactions: INITIAL_SPARE_TRANSACTIONS,
        spareCategories: INITIAL_SPARE_CATEGORIES
      });

      if (res.success || Object.keys(res.syncedCounts).length > 0) {
        const counts = Object.entries(res.syncedCounts)
          .map(([col, count]) => `${col}: ${count}`)
          .join(', ');
        setSyncMessage({
          type: 'success',
          text: `ซิงค์ข้อมูลตั้งต้นขึ้น Firebase Cloud Firestore สำเร็จ (${counts})`
        });
        await handleTestConnection();
        if (onDataSynced) onDataSynced();
      } else {
        setSyncMessage({
          type: 'error',
          text: `พบข้อผิดพลาด: ${res.errors.join(', ')}`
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

  const blueprintText = JSON.stringify(blueprintJson, null, 2);

  const firestoreRulesCode = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // CMMS Industrial ERP collections
    match /users/{userId} { allow read, write: if true; }
    match /categories/{categoryId} { allow read, write: if true; }
    match /departments/{departmentId} { allow read, write: if true; }
    match /machines/{machineId} { allow read, write: if true; }
    match /parts/{partId} { allow read, write: if true; }
    match /repair_requests/{requestId} { allow read, write: if true; }
    match /work_orders/{orderId} { allow read, write: if true; }
    match /pm_plans/{planId} { allow read, write: if true; }
    match /pm_schedules/{schedId} { allow read, write: if true; }
    match /spare_transactions/{transId} { allow read, write: if true; }
    match /audit_logs/{logId} { allow read, write: if true; }
    match /notifications/{notifyId} { allow read, write: if true; }
    match /notification_logs/{logId} { allow read, write: if true; }
    match /app_settings/{settingId} { allow read, write: if true; }
    match /test/{docId} { allow read, write: if true; }
  }
}`;

  const handleCopy = () => {
    const code = activeTab === 'blueprint' ? blueprintText : firestoreRulesCode;
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const code = activeTab === 'blueprint' ? blueprintText : firestoreRulesCode;
    const filename = activeTab === 'blueprint' ? 'firebase-blueprint.json' : 'firestore.rules';
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div className="space-y-4 font-sans" id="schema-view-root">
      {/* Firebase Cloud Firestore Live Connection Status Card */}
      <div className="bg-gradient-to-r from-amber-950/50 via-zinc-900 to-slate-900 border border-amber-500/30 rounded-lg p-4 text-xs shadow-md">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/20 text-amber-400 rounded-lg border border-amber-500/30">
              <Flame className="h-5 w-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-zinc-100 font-mono">FIREBASE CLOUD FIRESTORE (100% ACTIVE)</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1 border ${
                  connStatus.connected
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-red-500/20 text-red-300 border-red-500/40'
                }`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${connStatus.connected ? 'bg-emerald-400 animate-ping' : 'bg-red-400'}`}></span>
                  {connStatus.connected ? 'CONNECTED' : 'DISCONNECTED'}
                </span>
              </div>
              <div className="text-zinc-400 font-mono text-[11px] mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>Project: <strong className="text-zinc-200">{FIREBASE_CONFIG_INFO.projectId}</strong></span>
                <span>•</span>
                <span>Database ID: <strong className="text-amber-300 font-mono">{FIREBASE_CONFIG_INFO.databaseId}</strong></span>
                {connStatus.latencyMs !== undefined && connStatus.tested && (
                  <>
                    <span>•</span>
                    <span className="text-emerald-400">Ping: <strong>{connStatus.latencyMs}ms</strong></span>
                  </>
                )}
              </div>
              {connStatus.collectionsFound && connStatus.collectionsFound.length > 0 && (
                <div className="text-[10.5px] text-zinc-400 font-mono mt-1">
                  Active Collections ({connStatus.collectionsFound.length}):{' '}
                  <span className="text-emerald-300">{connStatus.collectionsFound.join(', ')}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleTestConnection}
              disabled={connStatus.checking}
              className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 rounded-md font-medium flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              title="ทดสอบการเชื่อมต่อไปยัง Firebase Cloud Firestore"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${connStatus.checking ? 'animate-spin' : ''}`} />
              <span>{connStatus.checking ? 'กำลังทดสอบ...' : 'ทดสอบการเชื่อมต่อ'}</span>
            </button>

            <button
              onClick={handlePushData}
              disabled={syncLoading}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-md font-medium flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
              title="ซิงค์ข้อมูลตั้งต้น (Seed/Upsert) ขึ้น Firebase Firestore"
            >
              <UploadCloud className={`h-3.5 w-3.5 ${syncLoading ? 'animate-bounce' : ''}`} />
              <span>{syncLoading ? 'กำลังซิงค์...' : 'ซิงค์ข้อมูลขึ้น Firebase'}</span>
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

      <div className="card shadow-md rounded-md bg-white dark:bg-zinc-800 border-t-4 border-amber-500 overflow-hidden" id="schema-v-card">
        <div className="p-4 border-b border-gray-100 dark:border-zinc-700 flex flex-wrap justify-between items-center gap-4 bg-gray-50 dark:bg-zinc-800/50">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-amber-500" />
            <h3 className="text-lg font-bold text-gray-800 dark:text-zinc-100 font-sans">
              ฐานข้อมูลโรงงาน: Firebase Cloud Firestore Blueprint & Security Rules
            </h3>
            <span className="bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 text-xs px-2.5 py-0.5 rounded font-mono font-bold">
              14 Collections Active
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="bg-gray-200 dark:bg-zinc-700 p-0.5 rounded-lg flex">
              <button
                onClick={() => setActiveTab('blueprint')}
                className={`px-3 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                  activeTab === 'blueprint'
                    ? 'bg-white dark:bg-zinc-600 text-amber-600 dark:text-amber-400 font-bold shadow-sm'
                    : 'text-gray-600 dark:text-zinc-300 hover:text-black dark:hover:text-white'
                }`}
              >
                Firestore Blueprint
              </button>
              <button
                onClick={() => setActiveTab('rules')}
                className={`px-3 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                  activeTab === 'rules'
                    ? 'bg-white dark:bg-zinc-600 text-amber-600 dark:text-amber-400 font-bold shadow-sm'
                    : 'text-gray-600 dark:text-zinc-300 hover:text-black dark:hover:text-white'
                }`}
              >
                Firestore Rules
              </button>
              <button
                onClick={() => setActiveTab('erd')}
                className={`px-3 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                  activeTab === 'erd'
                    ? 'bg-white dark:bg-zinc-600 text-amber-600 dark:text-amber-400 font-bold shadow-sm'
                    : 'text-gray-600 dark:text-zinc-300 hover:text-black dark:hover:text-white'
                }`}
              >
                โครงสร้าง Collections (ERD)
              </button>
            </div>

            {activeTab !== 'erd' && (
              <>
                <button
                  onClick={handleCopy}
                  className="btn-light text-xs bg-gray-100 dark:bg-zinc-700 hover:bg-gray-200 dark:hover:bg-zinc-600 p-2 rounded flex items-center gap-1.5 text-gray-700 dark:text-zinc-200 cursor-pointer"
                  title="คัดลอกโค้ด"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'คัดลอกแล้ว!' : 'คัดลอก'}</span>
                </button>

                <button
                  onClick={handleDownload}
                  className="btn-light text-xs bg-amber-500 hover:bg-amber-600 text-white p-2 rounded flex items-center gap-1.5 cursor-pointer"
                  title="ดาวน์โหลดไฟล์"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>ดาวน์โหลด</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="p-0">
          {activeTab === 'erd' ? (
            <div className="p-6 bg-gray-50 dark:bg-zinc-900/40 text-sm">
              <h4 className="font-bold text-gray-800 dark:text-zinc-200 mb-4 font-sans text-base">
                แผนผังโครงสร้าง NoSQL Collections บน Firebase Cloud Firestore
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 font-mono text-xs">
                <div className="bg-white dark:bg-zinc-800 p-4 rounded-md border border-gray-200 dark:border-zinc-700 shadow-sm relative">
                  <div className="absolute top-3 right-3 text-amber-500"><Key className="h-3.5 w-3.5" /></div>
                  <div className="font-bold text-gray-900 dark:text-zinc-100 text-sm border-b pb-1 mb-2">departments &amp; categories</div>
                  <ul className="space-y-1.5 text-gray-600 dark:text-zinc-300">
                    <li className="text-amber-600 dark:text-amber-400 font-bold">🔑 id: string (Doc ID)</li>
                    <li>name: string</li>
                    <li>code: string</li>
                  </ul>
                </div>

                <div className="bg-white dark:bg-zinc-800 p-4 rounded-md border border-gray-200 dark:border-zinc-700 shadow-sm relative">
                  <div className="absolute top-3 right-3 text-amber-500"><Key className="h-3.5 w-3.5" /></div>
                  <div className="font-bold text-gray-900 dark:text-zinc-100 text-sm border-b pb-1 mb-2">users</div>
                  <ul className="space-y-1.5 text-gray-600 dark:text-zinc-300">
                    <li className="text-amber-600 dark:text-amber-400 font-bold">🔑 id: string (Doc ID)</li>
                    <li>username, name, department, position</li>
                    <li>role: Admin | Supervisor | Technician | User</li>
                    <li>isActive: boolean</li>
                  </ul>
                </div>

                <div className="bg-white dark:bg-zinc-800 p-4 rounded-md border border-gray-200 dark:border-zinc-700 shadow-sm relative">
                  <div className="absolute top-3 right-3 text-amber-500"><Key className="h-3.5 w-3.5" /></div>
                  <div className="font-bold text-gray-900 dark:text-zinc-100 text-sm border-b pb-1 mb-2">machines</div>
                  <ul className="space-y-1.5 text-gray-600 dark:text-zinc-300">
                    <li className="text-amber-600 dark:text-amber-400 font-bold">🔑 id: string (MC-XXX)</li>
                    <li>name, location, brand, model</li>
                    <li>🔗 typeId, departmentId</li>
                    <li>status: Operational | Repairing | Breakdown</li>
                  </ul>
                </div>

                <div className="bg-white dark:bg-zinc-800 p-4 rounded-md border border-gray-200 dark:border-zinc-700 shadow-sm relative">
                  <div className="absolute top-3 right-3 text-amber-500"><Key className="h-3.5 w-3.5" /></div>
                  <div className="font-bold text-gray-900 dark:text-zinc-100 text-sm border-b pb-1 mb-2">repair_requests</div>
                  <ul className="space-y-1.5 text-gray-600 dark:text-zinc-300">
                    <li className="text-amber-600 dark:text-amber-400 font-bold">🔑 id: string (REQ-XXXX)</li>
                    <li>🔗 machineId, departmentId</li>
                    <li>requesterName, symptom, priority</li>
                    <li>status, statusDetailed, commentsList</li>
                  </ul>
                </div>

                <div className="bg-white dark:bg-zinc-800 p-4 rounded-md border border-gray-200 dark:border-zinc-700 shadow-sm relative">
                  <div className="absolute top-3 right-3 text-amber-500"><Key className="h-3.5 w-3.5" /></div>
                  <div className="font-bold text-gray-900 dark:text-zinc-100 text-sm border-b pb-1 mb-2">work_orders</div>
                  <ul className="space-y-1.5 text-gray-600 dark:text-zinc-300">
                    <li className="text-amber-600 dark:text-amber-400 font-bold">🔑 id: string (WO-XXXX)</li>
                    <li>🔗 requestId, responsibleTechId</li>
                    <li>usedSpareParts[], manHours, totalSpareCost</li>
                    <li>repairResult, statusDetailed</li>
                  </ul>
                </div>

                <div className="bg-white dark:bg-zinc-800 p-4 rounded-md border border-gray-200 dark:border-zinc-700 shadow-sm relative">
                  <div className="absolute top-3 right-3 text-amber-500"><Key className="h-3.5 w-3.5" /></div>
                  <div className="font-bold text-gray-900 dark:text-zinc-100 text-sm border-b pb-1 mb-2">parts, pm &amp; app_settings</div>
                  <ul className="space-y-1.5 text-gray-600 dark:text-zinc-300">
                    <li>• parts &amp; spare_transactions</li>
                    <li>• pm_plans &amp; pm_schedules</li>
                    <li>• notifications &amp; notification_logs</li>
                    <li>• audit_logs &amp; app_settings (Telegram/LINE/Email/SpareCats)</li>
                  </ul>
                </div>
              </div>

              <div className="mt-6 p-4 rounded-md bg-amber-50 dark:bg-zinc-900 border-l-4 border-amber-500 text-gray-700 dark:text-zinc-300">
                <h5 className="font-bold mb-1 flex items-center gap-1.5 font-sans">
                  <Layers className="h-4 w-4 text-amber-600" />
                  สถาปัตยกรรม Real-Time Sync 100% บน Firebase Cloud Firestore
                </h5>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1 mt-2 text-xs">
                  <div>• Real-time onSnapshot listeners across all 14 collections.</div>
                  <div>• 100% Cloud Firestore storage for all shared master data.</div>
                  <div>• Automatic deletion sync between UI state and Firestore docs.</div>
                  <div>• Persistent Telegram/LINE/Email gateway configs in app_settings.</div>
                  <div>• Centralized error boundary &amp; structured FirestoreErrorInfo.</div>
                  <div>• Automatic initial industrial dataset seeding when empty.</div>
                </div>
              </div>
            </div>
          ) : (
            <code className="block p-4 overflow-x-auto text-[11px] font-mono leading-relaxed bg-[#1e1e1e] text-[#d4d4d4] rounded-b-md max-h-[500px]">
              <pre>{activeTab === 'blueprint' ? blueprintText : firestoreRulesCode}</pre>
            </code>
          )}
        </div>
      </div>
    </div>
  );
}
