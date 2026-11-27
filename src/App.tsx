/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, ErrorInfo, ReactNode } from 'react';
import {
  User, Machine, RepairRequest, WorkOrder, SparePart,
  PreventiveMaintenance, MaintenanceSchedule, SpareTransaction,
  SystemNotification, AuditLog, UserRole, LINEConfig, EmailConfig,
  TelegramConfig, NotificationEventSettings, NotificationLog, Department, MachineType
} from './types';
import {
  INITIAL_USERS, DEPARTMENTS, MACHINE_CATEGORIES, INITIAL_SPARE_CATEGORIES,
  INITIAL_MACHINES, INITIAL_SPARE_PARTS,
  INITIAL_REPAIR_REQUESTS, INITIAL_WORK_ORDERS, INITIAL_PREVENTIVE_MAINTENANCE,
  INITIAL_MAINTENANCE_SCHEDULE, INITIAL_SPARE_TRANSACTIONS,
  INITIAL_NOTIFICATIONS, INITIAL_AUDIT_LOGS
} from './data/mockData';

// Component imports
import AdminLTELayout from './components/AdminLTELayout';
import DashboardView from './components/DashboardView';
import MachinesView from './components/MachinesView';
import RepairRequestsView from './components/RepairRequestsView';
import WorkOrdersView from './components/WorkOrdersView';
import SparePartsView from './components/SparePartsView';
import PMView from './components/PMView';
import ReportsView from './components/ReportsView';
import UsersView from './components/UsersView';
import NotificationsSettingsView from './components/NotificationsSettingsView';
import SqlSchemaView from './components/SqlSchemaView';
import { sendLineAlert } from './lib/lineNotification';
import { dispatchCMMSNotification, CMMSNotificationEvent } from './lib/notificationService';
import { TelegramNotificationData } from './lib/telegramNotification';

import { Eye, EyeOff, AlertTriangle, RefreshCw } from 'lucide-react';
import {
  seedDatabaseIfEmpty,
  loadCollection,
  loadAppSetting,
  saveDocument,
  saveAppSetting,
  deleteDocument,
  subscribeCollection,
  subscribeDocument
} from './lib/firebase';

// React ErrorBoundary for Firestore & UI errors
interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare readonly props: ErrorBoundaryProps;
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด' };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[App ErrorBoundary]', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-900 text-zinc-100 flex items-center justify-center p-6 font-sans">
          <div className="max-w-lg w-full bg-zinc-800 border border-red-500/40 rounded-lg p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h2 className="text-base font-bold">เกิดข้อผิดพลาดในการเชื่อมต่อระบบ Firebase</h2>
            </div>
            <p className="text-xs text-zinc-300 bg-zinc-900 p-3 rounded border border-zinc-700 font-mono break-all">
              {this.state.errorMessage}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-bold flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              โหลดหน้าเว็บใหม่
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Helper to ensure unique IDs across records
const ensureUniqueEntities = <T extends { id: string }>(items: T[]): T[] => {
  const seen = new Set<string>();
  return items.map((item, index) => {
    if (!item.id || seen.has(item.id)) {
      const newId = `${item.id || 'ITEM'}-${Date.now().toString(36)}-${index}-${Math.random().toString(36).substring(2, 6)}`;
      seen.add(newId);
      return { ...item, id: newId };
    }
    seen.add(item.id);
    return item;
  });
};

// Default configurations
const DEFAULT_TELEGRAM_CONFIG: TelegramConfig = {
  isEnabled: true,
  botToken: '',
  chatId: '',
  groupName: 'กลุ่มแจ้งเตือนซ่อมบำรุง CMMS'
};

const DEFAULT_EVENT_SETTINGS: NotificationEventSettings = {
  onWorkOrderCreated: true,
  onTechnicianAssigned: true,
  onStatusChanged: true,
  onCommentAdded: true,
  onPhotoAdded: true,
  onWorkOrderClosed: true,
  onPmDone: true,
  onBreakdownCritical: true
};

const DEFAULT_LINE_CONFIG: LINEConfig = {
  isEnabled: false,
  token: '',
  recipientGroup: 'สตาฟช่างแผนกบำรุงรักษา A',
  apiMode: 'messaging_api',
  channelAccessToken: '',
  toUserIdOrGroupId: ''
};

const DEFAULT_EMAIL_CONFIG: EmailConfig = {
  isEnabled: false,
  smtpServer: 'smtp.mms-smartfactory.co.th',
  smtpPort: 587,
  senderEmail: 'mms-alert@mms-smartfactory.co.th',
  recipientEmails: 'eng-lead@mms-smartfactory.co.th, plant-manager@mms-smartfactory.co.th'
};

function CMMSApp() {
  // Global States (100% synced with Firebase Cloud Firestore)
  const [users, setUsers] = useState<User[]>(INITIAL_USERS);
  const [departments, setDepartments] = useState<Department[]>(DEPARTMENTS);
  const [machineCategories, setMachineCategories] = useState<MachineType[]>(MACHINE_CATEGORIES);
  const [spareCategories, setSpareCategories] = useState<string[]>(INITIAL_SPARE_CATEGORIES);
  const [machines, setMachines] = useState<Machine[]>(INITIAL_MACHINES);
  const [repairRequests, setRepairRequests] = useState<RepairRequest[]>(INITIAL_REPAIR_REQUESTS);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>(INITIAL_WORK_ORDERS);
  const [spareParts, setSpareParts] = useState<SparePart[]>(INITIAL_SPARE_PARTS);
  const [pmPlans, setPmPlans] = useState<PreventiveMaintenance[]>(INITIAL_PREVENTIVE_MAINTENANCE);
  const [pmSchedules, setPmSchedules] = useState<MaintenanceSchedule[]>(INITIAL_MAINTENANCE_SCHEDULE);
  const [transactions, setTransactions] = useState<SpareTransaction[]>(INITIAL_SPARE_TRANSACTIONS);
  const [notifications, setNotifications] = useState<SystemNotification[]>(() => ensureUniqueEntities(INITIAL_NOTIFICATIONS));
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => ensureUniqueEntities(INITIAL_AUDIT_LOGS));

  // Notification Gateway Configs & Logs (100% synced with Firebase Cloud Firestore)
  const [telegramConfig, setTelegramConfig] = useState<TelegramConfig>(DEFAULT_TELEGRAM_CONFIG);
  const [eventSettings, setEventSettings] = useState<NotificationEventSettings>(DEFAULT_EVENT_SETTINGS);
  const [notificationLogs, setNotificationLogs] = useState<NotificationLog[]>([]);
  const [lineConfig, setLineConfig] = useState<LINEConfig>(DEFAULT_LINE_CONFIG);
  const [emailConfig, setEmailConfig] = useState<EmailConfig>(DEFAULT_EMAIL_CONFIG);

  // Generic Firestore collection state sync helper (handles create, update, and delete)
  const createFirestoreCollectionSetter = <T extends { id: string }>(
    collectionName: string,
    rawSetter: React.Dispatch<React.SetStateAction<T[]>>
  ): React.Dispatch<React.SetStateAction<T[]>> => {
    return (updater) => {
      rawSetter((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        const prevMap = new Map(prev.map((item) => [item.id, item]));
        const nextIds = new Set(next.map((item) => item.id));

        // Save new or modified documents
        next.forEach((item) => {
          const old = prevMap.get(item.id);
          if (!old || JSON.stringify(old) !== JSON.stringify(item)) {
            saveDocument(collectionName, item).catch(console.error);
          }
        });

        // Delete removed documents
        prev.forEach((oldItem) => {
          if (!nextIds.has(oldItem.id)) {
            deleteDocument(collectionName, oldItem.id).catch(console.error);
          }
        });

        return next;
      });
    };
  };

  const handleSetUsers = createFirestoreCollectionSetter('users', setUsers);
  const handleSetDepartments = createFirestoreCollectionSetter('departments', setDepartments);
  const handleSetMachineCategories = createFirestoreCollectionSetter('categories', setMachineCategories);
  const handleSetMachines = createFirestoreCollectionSetter('machines', setMachines);
  const handleSetRepairRequests = createFirestoreCollectionSetter('repair_requests', setRepairRequests);
  const handleSetWorkOrders = createFirestoreCollectionSetter('work_orders', setWorkOrders);
  const handleSetSpareParts = createFirestoreCollectionSetter('parts', setSpareParts);
  const handleSetPmPlans = createFirestoreCollectionSetter('pm_plans', setPmPlans);
  const handleSetPmSchedules = createFirestoreCollectionSetter('pm_schedules', setPmSchedules);
  const handleSetTransactions = createFirestoreCollectionSetter('spare_transactions', setTransactions);
  const handleSetNotifications = createFirestoreCollectionSetter('notifications', setNotifications);
  const handleSetNotificationLogs = createFirestoreCollectionSetter('notification_logs', setNotificationLogs);

  const handleSetSpareCategories: React.Dispatch<React.SetStateAction<string[]>> = (value) => {
    setSpareCategories((prev) => {
      const next = typeof value === 'function' ? value(prev) : value;
      saveAppSetting('spare_categories', { items: next }).catch(console.error);
      return next;
    });
  };

  const handleSetTelegramConfig: React.Dispatch<React.SetStateAction<TelegramConfig>> = (value) => {
    setTelegramConfig((prev) => {
      const next = typeof value === 'function' ? value(prev) : value;
      saveAppSetting('telegram', next).catch(console.error);
      return next;
    });
  };

  const handleSetLineConfig: React.Dispatch<React.SetStateAction<LINEConfig>> = (value) => {
    setLineConfig((prev) => {
      const next = typeof value === 'function' ? value(prev) : value;
      saveAppSetting('line', next).catch(console.error);
      return next;
    });
  };

  const handleSetEmailConfig: React.Dispatch<React.SetStateAction<EmailConfig>> = (value) => {
    setEmailConfig((prev) => {
      const next = typeof value === 'function' ? value(prev) : value;
      saveAppSetting('email', next).catch(console.error);
      return next;
    });
  };

  const handleSetEventSettings: React.Dispatch<React.SetStateAction<NotificationEventSettings>> = (value) => {
    setEventSettings((prev) => {
      const next = typeof value === 'function' ? value(prev) : value;
      saveAppSetting('events', next).catch(console.error);
      return next;
    });
  };

  // Manual full refresh from Firebase Cloud Firestore
  const refreshAllData = async () => {
    try {
      await seedDatabaseIfEmpty();

      const [
        dbUsers,
        dbDepartments,
        dbCategories,
        dbMachines,
        dbRepair,
        dbWorkOrders,
        dbParts,
        dbPmPlans,
        dbPmScheds,
        dbTrans,
        dbNotifications,
        dbLogs,
        dbNotifLogs,
        dbSpareCats,
        dbTelegram,
        dbLine,
        dbEmail,
        dbEvents
      ] = await Promise.all([
        loadCollection<User>('users'),
        loadCollection<Department>('departments'),
        loadCollection<MachineType>('categories'),
        loadCollection<Machine>('machines'),
        loadCollection<RepairRequest>('repair_requests'),
        loadCollection<WorkOrder>('work_orders'),
        loadCollection<SparePart>('parts'),
        loadCollection<PreventiveMaintenance>('pm_plans'),
        loadCollection<MaintenanceSchedule>('pm_schedules'),
        loadCollection<SpareTransaction>('spare_transactions'),
        loadCollection<SystemNotification>('notifications'),
        loadCollection<AuditLog>('audit_logs'),
        loadCollection<NotificationLog>('notification_logs'),
        loadAppSetting<{ id: string; items: string[] }>('spare_categories'),
        loadAppSetting<TelegramConfig & { id: string }>('telegram'),
        loadAppSetting<LINEConfig & { id: string }>('line'),
        loadAppSetting<EmailConfig & { id: string }>('email'),
        loadAppSetting<NotificationEventSettings & { id: string }>('events')
      ]);

      if (dbUsers.length > 0) setUsers(dbUsers);
      if (dbDepartments.length > 0) setDepartments(dbDepartments);
      if (dbCategories.length > 0) setMachineCategories(dbCategories);
      setMachines(dbMachines);
      setRepairRequests(dbRepair);
      setWorkOrders(dbWorkOrders);
      setSpareParts(dbParts);
      setPmPlans(dbPmPlans);
      setPmSchedules(dbPmScheds);
      setTransactions(dbTrans);
      setNotifications(ensureUniqueEntities(dbNotifications));
      setAuditLogs(
        ensureUniqueEntities(dbLogs).sort((a, b) => (b.timestamp > a.timestamp ? 1 : -1))
      );
      setNotificationLogs(
        dbNotifLogs.sort((a, b) => (b.sentAt > a.sentAt ? 1 : -1))
      );
      if (dbSpareCats?.items) setSpareCategories(dbSpareCats.items);
      if (dbTelegram) {
        const { id: _id, ...rest } = dbTelegram;
        setTelegramConfig(rest);
      }
      if (dbLine) {
        const { id: _id, ...rest } = dbLine;
        setLineConfig(rest);
      }
      if (dbEmail) {
        const { id: _id, ...rest } = dbEmail;
        setEmailConfig(rest);
      }
      if (dbEvents) {
        const { id: _id, ...rest } = dbEvents;
        setEventSettings(rest);
      }
    } catch (err) {
      console.error('[Firebase] Refresh failed:', err);
      throw err;
    }
  };

  // Initialize Firebase seeding and attach 100% real-time Firestore onSnapshot listeners
  useEffect(() => {
    let isMounted = true;
    const unsubscribers: (() => void)[] = [];

    const initFirebaseRealtime = async () => {
      try {
        await seedDatabaseIfEmpty();
        if (!isMounted) return;

        unsubscribers.push(
          subscribeCollection<User>('users', (items) => {
            if (isMounted && items.length > 0) setUsers(items);
          }),
          subscribeCollection<Department>('departments', (items) => {
            if (isMounted) setDepartments(items);
          }),
          subscribeCollection<MachineType>('categories', (items) => {
            if (isMounted) setMachineCategories(items);
          }),
          subscribeCollection<Machine>('machines', (items) => {
            if (isMounted) setMachines(items);
          }),
          subscribeCollection<RepairRequest>('repair_requests', (items) => {
            if (isMounted) setRepairRequests(items);
          }),
          subscribeCollection<WorkOrder>('work_orders', (items) => {
            if (isMounted) setWorkOrders(items);
          }),
          subscribeCollection<SparePart>('parts', (items) => {
            if (isMounted) setSpareParts(items);
          }),
          subscribeCollection<PreventiveMaintenance>('pm_plans', (items) => {
            if (isMounted) setPmPlans(items);
          }),
          subscribeCollection<MaintenanceSchedule>('pm_schedules', (items) => {
            if (isMounted) setPmSchedules(items);
          }),
          subscribeCollection<SpareTransaction>('spare_transactions', (items) => {
            if (isMounted) setTransactions(items);
          }),
          subscribeCollection<SystemNotification>('notifications', (items) => {
            if (isMounted) {
              setNotifications(
                ensureUniqueEntities(items).sort((a, b) => (b.timestamp > a.timestamp ? 1 : -1))
              );
            }
          }),
          subscribeCollection<AuditLog>('audit_logs', (items) => {
            if (isMounted) {
              setAuditLogs(
                ensureUniqueEntities(items).sort((a, b) => (b.timestamp > a.timestamp ? 1 : -1))
              );
            }
          }),
          subscribeCollection<NotificationLog>('notification_logs', (items) => {
            if (isMounted) {
              setNotificationLogs(items.sort((a, b) => (b.sentAt > a.sentAt ? 1 : -1)));
            }
          }),
          subscribeDocument<{ id: string; items: string[] }>('app_settings', 'spare_categories', (docData) => {
            if (isMounted && docData?.items) setSpareCategories(docData.items);
          }),
          subscribeDocument<TelegramConfig & { id: string }>('app_settings', 'telegram', (docData) => {
            if (isMounted && docData) {
              const { id: _id, ...rest } = docData;
              setTelegramConfig(rest);
            }
          }),
          subscribeDocument<LINEConfig & { id: string }>('app_settings', 'line', (docData) => {
            if (isMounted && docData) {
              const { id: _id, ...rest } = docData;
              setLineConfig(rest);
            }
          }),
          subscribeDocument<EmailConfig & { id: string }>('app_settings', 'email', (docData) => {
            if (isMounted && docData) {
              const { id: _id, ...rest } = docData;
              setEmailConfig(rest);
            }
          }),
          subscribeDocument<NotificationEventSettings & { id: string }>('app_settings', 'events', (docData) => {
            if (isMounted && docData) {
              const { id: _id, ...rest } = docData;
              setEventSettings(rest);
            }
          })
        );
      } catch (err) {
        console.error('[Firebase] Realtime initialization failed:', err);
      }
    };

    initFirebaseRealtime();

    return () => {
      isMounted = false;
      unsubscribers.forEach((unsub) => unsub());
    };
  }, []);

  // Layout preference
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [currentView, setCurrentView] = useState('dashboard');

  // Auth state
  const [currentUser, setCurrentUser] = useState<User | null>(INITIAL_USERS[0]);
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('123456');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Google Auth Modal State
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [customGmail, setCustomGmail] = useState('');
  const [customGmailName, setCustomGmailName] = useState('');
  const [customGmailRole, setCustomGmailRole] = useState<UserRole>('Technician');

  const handleGoogleLogin = (email: string, name: string, role: UserRole) => {
    const formattedEmail = email.trim().toLowerCase();
    if (!formattedEmail.includes('@')) {
      alert('กรุณากรอกอีเมลให้ถูกต้อง!');
      return;
    }

    const prefix = formattedEmail.split('@')[0];

    let resolvedUser = users.find((u) => u.username === prefix || u.id === formattedEmail);

    if (!resolvedUser) {
      const newUser: User = {
        id: formattedEmail,
        username: prefix,
        name: name || prefix.toUpperCase(),
        department: 'แผนกวิศวกรรมบำรุงรักษา (ENG)',
        position: `Google Account (${role})`,
        role: role,
        isActive: true
      };
      handleSetUsers((prev) => [...prev, newUser]);
      resolvedUser = newUser;
    }

    setCurrentUser(resolvedUser);
    addAuditLog(
      'Google Login',
      `Signed in via Google (${formattedEmail}). Saved profile UID: ${formattedEmail}, Role: ${resolvedUser.role} to Cloud Firestore`
    );
    triggerNotification(
      'เข้าสู่ระบบสำเร็จ',
      `ยินดีต้อนรับคุณ ${resolvedUser.name} (${resolvedUser.role})`,
      'success'
    );
    setCurrentView('dashboard');
    setShowGoogleModal(false);
  };

  // Unified Multi-Channel Dispatcher
  const dispatchNotification = async (
    eventType: CMMSNotificationEvent,
    data: TelegramNotificationData
  ) => {
    try {
      const res = await dispatchCMMSNotification(eventType, data, {
        telegramConfig,
        lineConfig,
        emailConfig,
        eventSettings,
        addNotificationLog: (log) => {
          setNotificationLogs((prev) => [log, ...prev].slice(0, 100));
        },
        triggerSystemNotification: triggerNotification
      });
      return res;
    } catch (err) {
      console.error('[DispatchNotification Error]', err);
    }
  };

  // Hot linking selection
  const [autoSelectRequestId, setAutoSelectRequestId] = useState<string | undefined>(undefined);

  // Core Alert Trigger Function (persisted to Firestore)
  const triggerNotification = (
    title: string,
    message: string,
    type: 'info' | 'warning' | 'danger' | 'success'
  ) => {
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const nextId = `NTF-${uniqueSuffix}`;
    const newAlert: SystemNotification = {
      id: nextId,
      title,
      message,
      type,
      timestamp: new Date().toISOString(),
      isRead: false
    };
    setNotifications((prev) => {
      const filtered = prev.filter((n) => n.id !== nextId);
      const next = [newAlert, ...filtered];
      saveDocument('notifications', newAlert).catch(console.error);
      return next;
    });
  };

  // Core Logging Function (persisted to Firestore)
  const addAuditLog = (action: string, details: string) => {
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const nextId = `LOG-${uniqueSuffix}`;
    const newLog: AuditLog = {
      id: nextId,
      userId: currentUser?.id || 'GUEST',
      userName: currentUser?.name || 'Guest Operator',
      userRole: currentUser?.role || 'User',
      action,
      timestamp: new Date().toISOString(),
      details
    };
    setAuditLogs((prev) => {
      const filtered = prev.filter((l) => l.id !== nextId);
      const next = [newLog, ...filtered];
      saveDocument('audit_logs', newLog).catch(console.error);
      return next;
    });
  };

  // Core LINE Notification Trigger
  const triggerLineAlert = (
    eventType: 'breakdown' | 'work_order_assign' | 'work_order_complete' | 'pm_done' | 'general',
    data: any
  ) => {
    sendLineAlert(lineConfig, eventType, data)
      .then((res) => {
        if (res.success) {
          console.log('[LINE Alert SUCCESS]', res.message);
        } else {
          console.warn('[LINE Alert BYPASSED/DISABLED]', res.message);
        }
      })
      .catch((err) => {
        console.error('[LINE Alert ERROR]', err);
      });
  };

  // Fast route routing from ticket link
  const handleNavigateToWorkOrderWithReq = (reqId: string) => {
    setAutoSelectRequestId(reqId);
    setCurrentView('workorder');
    triggerNotification('เชื่อมต่อใบงานสำเร็จ', `กรุณากรอกผลซ่อมเพื่อปิดใบนัด ${reqId}`, 'info');
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedUser = users.find(
      (u) => u.username === usernameInput.toLowerCase().trim() && u.isActive
    );
    if (resolvedUser) {
      setCurrentUser(resolvedUser);
      addAuditLog('Login Successfully', `Granted application ingress gate with role ${resolvedUser.role}`);
      setCurrentView('dashboard');
    } else {
      alert('ไม่พบบัญชีผู้ใช้งานที่เปิดหรือคีย์รหัสผ่านถูกต้อง! กรุณาตรวจสอบหรือใช้บัญชีด่วนด้านล่าง');
    }
  };

  const handleQuickLogin = (userObj: User) => {
    setCurrentUser(userObj);
    addAuditLog(
      'Login via Quick Testing Card',
      `Bypassed gate credentials for direct role test as: ${userObj.name} (${userObj.role})`
    );
    setCurrentView('dashboard');
  };

  const handleLogout = () => {
    addAuditLog('Logout', 'Successfully exited MMS industrial interface');
    setCurrentUser(null);
    setUsernameInput('');
  };

  return (
    <div className={isDarkMode ? 'dark' : ''}>
      {/* 1. GUEST/LOGIN VIEW SECTION */}
      {!currentUser ? (
        <div className="min-h-screen bg-slate-900 text-zinc-100 flex flex-col justify-center items-center p-4 selection:bg-blue-500 font-sans">
          <div className="w-full max-w-md bg-zinc-800 rounded-lg shadow-2xl border border-zinc-700 overflow-hidden">
            {/* Header pattern */}
            <div className="bg-gradient-to-r from-blue-600 via-emerald-600 to-orange-500 p-5 text-center">
              <span className="p-1 px-2.5 bg-white text-slate-900 font-mono font-black rounded tracking-widest text-xs shadow-md">
                MMS ERP
              </span>
              <h2 className="text-white font-bold text-lg mt-2 tracking-tight">ระบบบันทึกงานซ่อมบำรุงเครื่องจักร</h2>
              <p className="text-blue-100 text-[10.5px] tracking-wider uppercase mt-1">
                Maintenance Management System (MMS)
              </p>
            </div>

            {/* Login form */}
            <form onSubmit={handleLogin} className="p-6 space-y-4 text-xs font-sans">
              <div className="space-y-1">
                <label className="block text-zinc-400 font-bold">ชื่อบัญชีผู้ใช้ระบบ (Username)</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="ป้อนชื่อผู้ใช้ เช่น admin หรือ tech1"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded p-2.5 pl-8 text-white focus:outline-none focus:border-blue-500 text-xs"
                  />
                  <div className="absolute left-2.5 top-3 text-zinc-500">👤</div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-zinc-400 font-bold">รหัสผ่านเข้าใช้งาน (MMS Key)</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded p-2.5 pl-8 text-white focus:outline-none focus:border-emerald-500 tracking-widest text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-2.5 text-zinc-500 font-bold hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                  <div className="absolute left-2.5 top-3 text-zinc-500">🔒</div>
                </div>
              </div>

              <div className="flex justify-between items-center text-[10.5px]">
                <label className="flex items-center gap-1.5 cursor-pointer text-zinc-400">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded text-blue-500 focus:ring-0"
                  />
                  <span>จดจำรหัสผ่านผู้ใช้งาน</span>
                </label>
                <button
                  type="button"
                  onClick={() => alert('กรุณาติดต่อหัวหน้าแผนกวิศวกรรมบำรุงรักษาเพื่อรีเซ็ตรหัสผ่าน')}
                  className="text-blue-400 hover:underline cursor-pointer"
                >
                  ลืมรหัสผ่าน?
                </button>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-blue-500 hover:bg-blue-600 font-bold text-white rounded shadow-md transition-all cursor-pointer font-sans"
              >
                ยืนยันการเข้าสู่ระบบ
              </button>

              <div className="flex items-center justify-center my-2.5 text-zinc-500 font-bold text-[10px]">
                <div className="border-t border-zinc-700 flex-1"></div>
                <span className="px-2.5">หรือเข้าผ่าน GOOGLE AUTHENTICATION</span>
                <div className="border-t border-zinc-700 flex-1"></div>
              </div>

              <button
                type="button"
                onClick={() => setShowGoogleModal(true)}
                className="w-full py-2.5 bg-white hover:bg-gray-100 text-gray-900 font-bold rounded shadow-md border border-gray-300 transition-all cursor-pointer flex items-center justify-center gap-2 font-sans"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.85z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.85c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
                <span>Sign in with Google GMail</span>
              </button>
            </form>

            {/* Quick Testing accounts sector */}
            <div className="p-5 bg-zinc-900/60 border-t border-zinc-700 text-xs font-sans">
              <span className="text-zinc-500 text-[10px] font-bold block mb-2 text-center">
                🎯 บัญชีผู้ใช้จำลองเพื่อทดสอบสิทธิ์ Role-Based Access:
              </span>
              <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                {users.slice(0, 4).map((u) => (
                  <button
                    key={u.id}
                    onClick={() => handleQuickLogin(u)}
                    className="p-2 bg-zinc-800 hover:bg-zinc-750 rounded border border-zinc-700 hover:border-zinc-500 text-left cursor-pointer transition flex items-center justify-between"
                  >
                    <div>
                      <span className="font-bold text-gray-200 block">{u.username}</span>
                      <span className="text-[9.5px] text-zinc-400">{u.role}</span>
                    </div>
                    <span className="text-[10px]">👉</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Google Account Selection Popup */}
          {showGoogleModal && (
            <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50 animate-fade-in font-sans">
              <div className="bg-white text-zinc-800 rounded-lg shadow-2xl max-w-sm w-full border-t-4 border-blue-600 overflow-hidden text-xs">
                <div className="p-5 text-center border-b border-gray-100">
                  <div className="flex justify-center mb-1">
                    <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.85z" fill="#FBBC05" />
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.85c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                    </svg>
                  </div>
                  <h4 className="font-bold text-gray-900 text-sm">ลงชื่อเข้าใช้ด้วย Google</h4>
                  <p className="text-gray-500 text-[11px] mt-0.5">
                    เพื่อดำเนินการต่อยัง <strong>ideva-os-cmms</strong>
                  </p>
                </div>

                <div className="p-4 space-y-2.5">
                  <span className="text-gray-400 font-bold block text-[10px] uppercase tracking-wider">
                    บัญชีที่ลงทะเบียนในอุปกรณ์:
                  </span>

                  <button
                    onClick={() => handleGoogleLogin('appid.artkitthana@gmail.com', 'Art Kitthana', 'Admin')}
                    className="w-full p-2.5 rounded border border-gray-250 hover:bg-blue-50/50 hover:border-blue-400 text-left transition flex items-center gap-3 cursor-pointer"
                  >
                    <div className="h-8 w-8 rounded-full bg-red-55/10 border text-red-600 font-bold flex items-center justify-center uppercase">
                      AK
                    </div>
                    <div>
                      <span className="font-bold text-gray-800 block">Art Kitthana</span>
                      <span className="text-gray-500 text-[10px]">appid.artkitthana@gmail.com (Role: Admin)</span>
                    </div>
                  </button>

                  <button
                    onClick={() => handleGoogleLogin('manager.ideva@gmail.com', 'Somchai Manager', 'Supervisor')}
                    className="w-full p-2.5 rounded border border-gray-250 hover:bg-blue-50/50 hover:border-blue-400 text-left transition flex items-center gap-3 cursor-pointer"
                  >
                    <div className="h-8 w-8 rounded-full bg-orange-55/10 border text-orange-600 font-bold flex items-center justify-center uppercase">
                      SM
                    </div>
                    <div>
                      <span className="font-bold text-gray-800 block">Somchai Manager</span>
                      <span className="text-gray-500 text-[10px]">manager.ideva@gmail.com (Role: Supervisor)</span>
                    </div>
                  </button>

                  <button
                    onClick={() => handleGoogleLogin('engineer.wichai@gmail.com', 'Wichai Engineer', 'Technician')}
                    className="w-full p-2.5 rounded border border-gray-250 hover:bg-blue-50/50 hover:border-blue-400 text-left transition flex items-center gap-3 cursor-pointer"
                  >
                    <div className="h-8 w-8 rounded-full bg-blue-55/10 border text-blue-600 font-bold flex items-center justify-center uppercase">
                      WE
                    </div>
                    <div>
                      <span className="font-bold text-gray-800 block">Wichai Engineer</span>
                      <span className="text-gray-500 text-[10px]">engineer.wichai@gmail.com (Role: Technician)</span>
                    </div>
                  </button>

                  <div className="border-t pt-3 mt-1.5 space-y-2">
                    <span className="text-gray-400 font-bold block text-[10px] uppercase tracking-wider">
                      ใช้บัญชีอื่น (Auto-create in Firestore):
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="ชื่อ-นามสกุล..."
                        value={customGmailName}
                        onChange={(e) => setCustomGmailName(e.target.value)}
                        className="rounded border border-gray-300 p-2 text-xs text-gray-900 bg-white"
                      />
                      <select
                        value={customGmailRole}
                        onChange={(e) => setCustomGmailRole(e.target.value as UserRole)}
                        className="rounded border border-gray-300 p-2 text-xs text-gray-900 bg-white"
                      >
                        <option value="Admin">ผู้ดูแลระบบ (Admin)</option>
                        <option value="Supervisor">ผู้ตรวจสอบ (Supervisor)</option>
                        <option value="Technician">ช่างเทคนิค (Technician)</option>
                        <option value="User">ผู้แจ้งทั่วไป (User)</option>
                      </select>
                    </div>
                    <div className="relative">
                      <input
                        type="email"
                        placeholder="กรอกบัญชี @gmail.com ใดๆ..."
                        value={customGmail}
                        onChange={(e) => setCustomGmail(e.target.value)}
                        className="w-full rounded border border-gray-300 p-2 pr-12 text-xs text-gray-900 bg-white"
                      />
                      <button
                        onClick={() => {
                          if (!customGmail.trim() || !customGmail.toLowerCase().endsWith('@gmail.com')) {
                            alert('กรุณากรอก Gmail ที่ลงท้ายด้วย @gmail.com เท่านั้น!');
                            return;
                          }
                          handleGoogleLogin(
                            customGmail,
                            customGmailName || customGmail.split('@')[0],
                            customGmailRole
                          );
                        }}
                        className="absolute right-1 top-1 bg-blue-600 hover:bg-blue-750 text-white font-bold px-2 py-1 rounded text-[10.5px] cursor-pointer"
                      >
                        ถัดไป
                      </button>
                    </div>
                  </div>
                </div>

                <div className="bg-gray-50 p-3.5 border-t border-gray-100 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowGoogleModal(false)}
                    className="text-gray-500 hover:text-gray-800 font-bold cursor-pointer text-xs"
                  >
                    ยกเลิก
                  </button>
                </div>
              </div>
            </div>
          )}

          <span className="text-[10.2px] text-zinc-500 mt-4">
            ideva-os-cmms Maintenance Management System 2026.
          </span>
        </div>
      ) : (
        // 2. LOGGED INDUSTRIAL SYSTEM LAYOUT
        <AdminLTELayout
          currentView={currentView}
          setCurrentView={setCurrentView}
          currentUserRole={currentUser.role}
          currentUserName={currentUser.name}
          isDarkMode={isDarkMode}
          setIsDarkMode={setIsDarkMode}
          onLogout={handleLogout}
          notifications={notifications}
          clearNotifications={() => handleSetNotifications([])}
        >
          {currentView === 'dashboard' && (
            <DashboardView
              machines={machines}
              repairRequests={repairRequests}
              workOrders={workOrders}
              spareParts={spareParts}
              notifications={notifications}
              auditLogs={auditLogs}
              onNavigateToView={setCurrentView}
              triggerNotification={triggerNotification}
              onNavigateToWorkOrderWithReq={handleNavigateToWorkOrderWithReq}
              onRefreshData={refreshAllData}
            />
          )}

          {currentView === 'machines' && (
            <MachinesView
              machines={machines}
              setMachines={handleSetMachines}
              departments={departments}
              setDepartments={handleSetDepartments}
              categories={machineCategories}
              setCategories={handleSetMachineCategories}
              currentUserRole={currentUser.role}
              addAuditLog={addAuditLog}
              triggerNotification={triggerNotification}
            />
          )}

          {currentView === 'repair' && (
            <RepairRequestsView
              requests={repairRequests}
              setRequests={handleSetRepairRequests}
              machines={machines}
              departments={departments}
              users={users}
              currentUserRole={currentUser.role}
              currentUserName={currentUser.name}
              addAuditLog={addAuditLog}
              triggerNotification={triggerNotification}
              triggerLineAlert={triggerLineAlert}
              onDispatchNotification={dispatchNotification}
              onNavigateToWorkOrderWithReq={handleNavigateToWorkOrderWithReq}
            />
          )}

          {currentView === 'workorder' && (
            <WorkOrdersView
              workOrders={workOrders}
              setWorkOrders={handleSetWorkOrders}
              requests={repairRequests}
              setRequests={handleSetRepairRequests}
              machines={machines}
              setMachines={handleSetMachines}
              spareParts={spareParts}
              setSpareParts={handleSetSpareParts}
              addAuditLog={addAuditLog}
              triggerNotification={triggerNotification}
              triggerLineAlert={triggerLineAlert}
              onDispatchNotification={dispatchNotification}
              currentUserRole={currentUser.role}
              currentUserName={currentUser.name}
              autoSelectRequestId={autoSelectRequestId}
              clearAutoSelectRequest={() => setAutoSelectRequestId(undefined)}
              setTransactions={handleSetTransactions}
              transactions={transactions}
            />
          )}

          {currentView === 'spareparts' && (
            <SparePartsView
              spareParts={spareParts}
              setSpareParts={handleSetSpareParts}
              transactions={transactions}
              setTransactions={handleSetTransactions}
              categories={spareCategories}
              setCategories={handleSetSpareCategories}
              currentUserRole={currentUser.role}
              currentUserName={currentUser.name}
              addAuditLog={addAuditLog}
              triggerNotification={triggerNotification}
            />
          )}

          {currentView === 'pm' && (
            <PMView
              pmPlans={pmPlans}
              setPmPlans={handleSetPmPlans}
              schedules={pmSchedules}
              setSchedules={handleSetPmSchedules}
              machines={machines}
              currentUserRole={currentUser.role}
              currentUserName={currentUser.name}
              addAuditLog={addAuditLog}
              triggerNotification={triggerNotification}
              triggerLineAlert={triggerLineAlert}
              onDispatchNotification={dispatchNotification}
            />
          )}

          {currentView === 'reports' && (
            <ReportsView
              workOrders={workOrders}
              repairRequests={repairRequests}
              machines={machines}
              departments={departments}
              users={users}
            />
          )}

          {currentView === 'users' && (
            <UsersView
              users={users}
              setUsers={handleSetUsers}
              currentUserRole={currentUser.role}
              addAuditLog={addAuditLog}
              triggerNotification={triggerNotification}
            />
          )}

          {currentView === 'notifications' && (
            <NotificationsSettingsView
              telegramConfig={telegramConfig}
              setTelegramConfig={handleSetTelegramConfig}
              lineConfig={lineConfig}
              setLineConfig={handleSetLineConfig}
              emailConfig={emailConfig}
              setEmailConfig={handleSetEmailConfig}
              eventSettings={eventSettings}
              setEventSettings={handleSetEventSettings}
              notificationLogs={notificationLogs}
              setNotificationLogs={handleSetNotificationLogs}
              triggerNotification={triggerNotification}
              addAuditLog={addAuditLog}
            />
          )}

          {currentView === 'schema' && <SqlSchemaView onDataSynced={refreshAllData} />}
        </AdminLTELayout>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CMMSApp />
    </ErrorBoundary>
  );
}
