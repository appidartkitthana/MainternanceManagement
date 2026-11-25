/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Mail, 
  ShieldCheck, 
  RefreshCw, 
  Smartphone, 
  Key, 
  Send, 
  Layers, 
  MessageSquare, 
  Eye, 
  EyeOff,
  Sparkles,
  CheckCircle,
  AlertTriangle,
  Info,
  Check,
  X,
  ExternalLink,
  Bot,
  BellRing,
  History,
  CheckSquare,
  Clock,
  FileText,
  AlertOctagon,
  Image as ImageIcon
} from 'lucide-react';
import { LINEConfig, EmailConfig, TelegramConfig, NotificationEventSettings, NotificationLog } from '../types';
import { sendLineAlert } from '../lib/lineNotification';
import { testTelegramConnection, compileTelegramHtml, sendTelegramAlert } from '../lib/telegramNotification';

interface NotificationsSettingsViewProps {
  telegramConfig: TelegramConfig;
  setTelegramConfig: React.Dispatch<React.SetStateAction<TelegramConfig>>;
  lineConfig: LINEConfig;
  setLineConfig: React.Dispatch<React.SetStateAction<LINEConfig>>;
  emailConfig: EmailConfig;
  setEmailConfig: React.Dispatch<React.SetStateAction<EmailConfig>>;
  eventSettings: NotificationEventSettings;
  setEventSettings: React.Dispatch<React.SetStateAction<NotificationEventSettings>>;
  notificationLogs: NotificationLog[];
  setNotificationLogs: React.Dispatch<React.SetStateAction<NotificationLog[]>>;
  triggerNotification: (title: string, message: string, type: 'info' | 'warning' | 'danger' | 'success') => void;
  addAuditLog: (action: string, details: string) => void;
}

export default function NotificationsSettingsView({
  telegramConfig,
  setTelegramConfig,
  lineConfig,
  setLineConfig,
  emailConfig,
  setEmailConfig,
  eventSettings,
  setEventSettings,
  notificationLogs,
  setNotificationLogs,
  triggerNotification,
  addAuditLog
}: NotificationsSettingsViewProps) {
  // Navigation Tabs
  const [activeTab, setActiveTab] = useState<'telegram' | 'line' | 'email' | 'events' | 'logs'>('telegram');

  // Telegram Config Form States
  const [tgEnabled, setTgEnabled] = useState(telegramConfig.isEnabled);
  const [tgBotToken, setTgBotToken] = useState(telegramConfig.botToken || '');
  const [tgChatId, setTgChatId] = useState(telegramConfig.chatId || '');
  const [tgGroupName, setTgGroupName] = useState(telegramConfig.groupName || '');
  const [showTgToken, setShowTgToken] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [tgTestResult, setTgTestResult] = useState<{ success: boolean; message: string; bot?: any } | null>(null);

  // LINE Config States
  const [apiMode, setApiMode] = useState<'notify' | 'messaging_api'>(lineConfig.apiMode || 'notify');
  const [lineToken, setLineToken] = useState(lineConfig.token || '');
  const [lineGrp, setLineGrp] = useState(lineConfig.recipientGroup || '');
  const [channelAccessToken, setChannelAccessToken] = useState(lineConfig.channelAccessToken || '');
  const [toUserIdOrGroupId, setToUserIdOrGroupId] = useState(lineConfig.toUserIdOrGroupId || '');
  const [lineEnabled, setLineEnabled] = useState(lineConfig.isEnabled);
  const [sendingLineTest, setSendingLineTest] = useState(false);

  // SMTP Config States
  const [smtpSrvr, setSmtpSrvr] = useState(emailConfig.smtpServer);
  const [smtpPrt, setSmtpPrt] = useState(emailConfig.smtpPort.toString());
  const [sndrEm, setSndrEm] = useState(emailConfig.senderEmail);
  const [rcptEm, setRcptEm] = useState(emailConfig.recipientEmails);
  const [emailEnabled, setEmailEnabled] = useState(emailConfig.isEnabled);
  const [sendingEmailTest, setSendingEmailTest] = useState(false);

  // Sync form states when Firebase-backed config props update
  useEffect(() => {
    setTgEnabled(telegramConfig.isEnabled);
    setTgBotToken(telegramConfig.botToken || '');
    setTgChatId(telegramConfig.chatId || '');
    setTgGroupName(telegramConfig.groupName || '');
  }, [telegramConfig]);

  useEffect(() => {
    setApiMode(lineConfig.apiMode || 'notify');
    setLineToken(lineConfig.token || '');
    setLineGrp(lineConfig.recipientGroup || '');
    setChannelAccessToken(lineConfig.channelAccessToken || '');
    setToUserIdOrGroupId(lineConfig.toUserIdOrGroupId || '');
    setLineEnabled(lineConfig.isEnabled);
  }, [lineConfig]);

  useEffect(() => {
    setSmtpSrvr(emailConfig.smtpServer);
    setSmtpPrt(emailConfig.smtpPort.toString());
    setSndrEm(emailConfig.senderEmail);
    setRcptEm(emailConfig.recipientEmails);
    setEmailEnabled(emailConfig.isEnabled);
  }, [emailConfig]);

  // Simulator Controls
  const [previewPlatform, setPreviewPlatform] = useState<'telegram' | 'line'>('telegram');
  const [previewEventType, setPreviewEventType] = useState<
    'work_order_created' | 'technician_assigned' | 'status_changed' | 'comment_added' | 'photo_added' | 'work_order_closed' | 'pm_done'
  >('work_order_created');
  const [previewImage, setPreviewImage] = useState('https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=500&auto=format&fit=crop&q=60');

  // Log Search/Filter
  const [logFilterChannel, setLogFilterChannel] = useState<'all' | 'telegram' | 'line' | 'email'>('all');
  const [logSearchQuery, setLogSearchQuery] = useState('');

  // Alerts
  const [activeAlert, setActiveAlert] = useState<{ msg: string; type: 'success' | 'danger' } | null>(null);

  const showAlert = (msg: string, type: 'success' | 'danger') => {
    setActiveAlert({ msg, type });
    setTimeout(() => setActiveAlert(null), 5000);
  };

  // 1. Save Telegram Configuration
  const handleSaveTelegram = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: TelegramConfig = {
      ...telegramConfig,
      isEnabled: tgEnabled,
      botToken: tgBotToken.trim(),
      chatId: tgChatId.trim(),
      groupName: tgGroupName.trim() || 'กลุ่มแจ้งเตือนซ่อมบำรุง CMMS',
      lastStatus: tgTestResult?.success ? 'connected' : telegramConfig.lastStatus || 'idle'
    };
    setTelegramConfig(updated);
    addAuditLog('Update Telegram Gateway', `Updated Telegram configuration. Status: ${tgEnabled ? 'Active' : 'Inactive'}, Chat ID: ${tgChatId}`);
    showAlert('บันทึกการตั้งค่า Telegram Notification Gateway สำเร็จแล้ว!', 'success');
    triggerNotification('บันทึก Telegram สำเร็จ', 'อัปเดตระบบส่งข้อความแจ้งเตือน Telegram เรียบร้อย', 'success');
  };

  // Test Telegram Connection
  const handleTestTelegram = async () => {
    if (!tgBotToken.trim() || !tgChatId.trim()) {
      showAlert('กรุณาระบุ Telegram Bot Token และ Group Chat ID ให้ครบถ้วนก่อนทดสอบ!', 'danger');
      return;
    }
    setTestingTelegram(true);
    setTgTestResult(null);

    try {
      const res = await testTelegramConnection(tgBotToken.trim(), tgChatId.trim());
      setTgTestResult(res);
      if (res.success) {
        showAlert('เชื่อมต่อ Telegram สำเร็จ! ได้ส่งข้อความทดสอบไปยังกลุ่มเรียบร้อยแล้ว 🚀', 'success');
        triggerNotification('Telegram Connected', `บอท @${res.bot?.username || 'TelegramBot'} พร้อมทำงาน`, 'success');
        addAuditLog('Test Telegram Connection', `Successfully connected to Telegram Bot @${res.bot?.username}`);
        setTelegramConfig(prev => ({
          ...prev,
          botUsername: res.bot?.username,
          lastStatus: 'connected',
          lastNotification: new Date().toISOString()
        }));
      } else {
        showAlert(`เชื่อมต่อ Telegram ไม่สำเร็จ: ${res.message}`, 'danger');
        triggerNotification('Telegram Connection Error', res.message, 'danger');
      }
    } catch (err: any) {
      showAlert(`เกิดข้อผิดพลาด: ${err.message}`, 'danger');
    } finally {
      setTestingTelegram(false);
    }
  };

  // 2. Save LINE Configuration
  const handleSaveLine = (e: React.FormEvent) => {
    e.preventDefault();
    setLineConfig({
      isEnabled: lineEnabled,
      apiMode,
      token: lineToken.trim(),
      recipientGroup: lineGrp.trim(),
      channelAccessToken: channelAccessToken.trim(),
      toUserIdOrGroupId: toUserIdOrGroupId.trim()
    });
    addAuditLog('Update LINE Configuration', `Updated LINE parameters in ${apiMode} mode. Status: ${lineEnabled ? 'Active' : 'Inactive'}`);
    showAlert('บันทึกกำหนดค่าช่องทาง LINE สำเร็จแล้ว!', 'success');
    triggerNotification('บันทึกสำเร็จ', `อัปเดตช่องทางรับข้อมูลผ่าน LINE ${apiMode === 'notify' ? 'Notify' : 'Flex Message'} สำเร็จ`, 'success');
  };

  // Test LINE Dispatch
  const testLineDispatch = async () => {
    if (apiMode === 'notify' && !lineToken) {
      showAlert('กรุณากรอก LINE Notify Access Token ก่อนทดสอบ!', 'danger');
      return;
    }
    if (apiMode === 'messaging_api' && (!channelAccessToken || !toUserIdOrGroupId)) {
      showAlert('กรุณากรอก Channel Access Token และ User/Group ID ปลายทางก่อนทดสอบ!', 'danger');
      return;
    }

    const testConfig: LINEConfig = {
      isEnabled: true,
      apiMode,
      token: lineToken,
      recipientGroup: lineGrp,
      channelAccessToken,
      toUserIdOrGroupId
    };

    setSendingLineTest(true);
    try {
      let lineEventType: 'breakdown' | 'work_order_assign' | 'work_order_complete' | 'pm_done' | 'general' = 'breakdown';
      if (previewEventType === 'technician_assigned') lineEventType = 'work_order_assign';
      else if (previewEventType === 'work_order_closed') lineEventType = 'work_order_complete';
      else if (previewEventType === 'pm_done') lineEventType = 'pm_done';

      const mockPayload = {
        title: 'แจ้งเหตุเครื่องจักร (MMS Simulator)',
        machineName: 'CNC Lathe Machine Type A3',
        machineCode: 'CNC-A3-104',
        location: 'Factory Zone C, Line 4',
        priority: 'High',
        symptom: 'พัดลมระบายความร้อนแกนขับมอเตอร์หลักขัดข้อง มีกลิ่นไหม้',
        requester: 'คุณธวัชชัย นิติกุล',
        technician: 'วิชัย ใจดี',
        orderNo: 'WO-2026-0244',
        actionTaken: 'ดำเนินการเปลี่ยนบอร์ดคัปเปลอร์และตลับลูกปืน',
        totalCost: 18700,
        manHours: 3.5,
        notes: 'ทดสอบระบบส่งสัญญาณความปลอดภัยผ่าน MMS Gateway',
        imageUrl: previewImage || undefined,
        dateTime: new Date().toLocaleString('th-TH')
      };

      const res = await sendLineAlert(testConfig, lineEventType, mockPayload);
      if (res.success) {
        showAlert(`ส่ง LINE สำเร็จ: ${res.message} (เช็คกลุ่มไลน์ของคุณ!)`, 'success');
        triggerNotification('LINE Alert Sent', `ทดสอบส่งข้อมูลสำเร็จเรียบร้อยแล้ว`, 'success');
        addAuditLog('Test LINE Alert', `Dispatched simulated ${apiMode} message successfully to LINE.`);
      } else {
        showAlert(`ส่งข้อความไม่สำเร็จ: ${res.message}`, 'danger');
      }
    } catch (err: any) {
      showAlert(`ข้อผิดพลาดการเชื่อมต่อ: ${err.message}`, 'danger');
    } finally {
      setSendingLineTest(false);
    }
  };

  // 3. Save Email Configuration
  const handleSaveEmail = (e: React.FormEvent) => {
    e.preventDefault();
    setEmailConfig({
      isEnabled: emailEnabled,
      smtpServer: smtpSrvr.trim(),
      smtpPort: parseInt(smtpPrt) || 587,
      senderEmail: sndrEm.trim(),
      recipientEmails: rcptEm.trim()
    });
    addAuditLog('Update SMTP Configuration', `Updated server: ${smtpSrvr}. Port: ${smtpPrt}.`);
    showAlert('บันทึกกำหนดค่าระบบ Email SMTP สำเร็จแล้ว!', 'success');
    triggerNotification('บันทึกสำเร็จ', 'ตั้งค่า Email Alert Gateway สำเร็จ', 'success');
  };

  // 4. Save Event Settings
  const toggleEventSetting = (key: keyof NotificationEventSettings) => {
    setEventSettings(prev => {
      const next = { ...prev, [key]: !prev[key] };
      addAuditLog('Update Event Toggles', `Toggled event ${String(key)}: ${next[key]}`);
      return next;
    });
    showAlert('อัปเดตการตั้งค่าการแจ้งเตือนรายเหตุการณ์แล้ว', 'success');
  };

  // Sample data for Telegram Simulator
  const sampleSimulatorData = {
    work_order_created: {
      orderNo: 'WO-2026-00125',
      machineName: 'เครื่องกลึง CNC Lathe A3',
      machineCode: 'MC-001',
      location: 'Factory Zone C, Line 4',
      priority: 'High',
      symptom: 'พัดลมระบายความร้อนแกนขับหยุดทำงาน มีกลิ่นไหม้และความร้อนขึ้นสูง',
      requester: 'ธวัชชัย นิติกุล (Supervisor)',
      dateTime: '21/08/2569 14:30',
      imageUrl: previewImage
    },
    technician_assigned: {
      orderNo: 'WO-2026-00125',
      machineName: 'เครื่องกลึง CNC Lathe A3',
      location: 'Factory Zone C, Line 4',
      technician: 'วิชัย ใจดี (Senior Technician)',
      assigner: 'สมชาย แสนสุข (Admin / Maintenance Lead)',
      dateTime: '21/08/2569 14:45'
    },
    status_changed: {
      orderNo: 'WO-2026-00125',
      machineName: 'เครื่องกลึง CNC Lathe A3',
      oldStatus: 'รับงานแล้ว',
      newStatus: 'กำลังซ่อม (In Progress)',
      actionTaken: 'เข้าพื้นที่ตรวจสอบมอเตอร์และเปลี่ยน Capacitor สำรอง',
      technician: 'วิชัย ใจดี',
      dateTime: '21/08/2569 15:10'
    },
    comment_added: {
      orderNo: 'WO-2026-00125',
      machineName: 'เครื่องกลึง CNC Lathe A3',
      commentAuthor: 'สมชาย แสนสุข (Supervisor)',
      commentText: 'ตรวจสอบระดับกระแสไฟและอุณหภูมิแบริ่งก่อนทำการทดสอบเดินเครื่องด้วยนะครับ',
      dateTime: '21/08/2569 15:25'
    },
    photo_added: {
      orderNo: 'WO-2026-00125',
      machineName: 'เครื่องกลึง CNC Lathe A3',
      technician: 'วิชัย ใจดี',
      photoCaption: 'สภาพแผงวงจรหลังจากเปลี่ยนชิ้นส่วนและทำความสะอาดฝุ่นอุตสาหกรรมเสร็จสิ้น',
      dateTime: '21/08/2569 15:40',
      imageUrl: previewImage
    },
    work_order_closed: {
      orderNo: 'WO-2026-00125',
      requestId: 'REQ-2026-00125',
      machineName: 'เครื่องกลึง CNC Lathe A3',
      machineCode: 'MC-001',
      location: 'Factory Zone C, Line 4',
      symptom: 'พัดลมระบายความร้อนแกนขับหยุดทำงาน',
      causeAnalysis: 'ตลับลูกปืนแบริ่งเสื่อมสภาพทำให้มอเตอร์ทำงานหนักและสะสมความร้อน',
      solutionDetails: 'เปลี่ยนตลับลูกปืน Bearing 6204 และสายพาน V-Belt ล้างระบบระบายความร้อน',
      technician: 'วิชัย ใจดี',
      startTime: '14:45 น.',
      endTime: '16:15 น.',
      manHours: 1.5,
      usedPartsSummary: 'Bearing 6204 (1 ชิ้น), V-Belt B-42 (1 เส้น)',
      spareCost: 1250,
      otherCost: 500,
      totalCost: 1750,
      repairResult: 'กลับมาใช้งานได้ปกติ (100% Operational)',
      machineStatus: 'Operational (พร้อมเดินเครื่องเต็มรูปแบบ)',
      dateTime: '21/08/2569 16:20'
    },
    pm_done: {
      orderNo: 'PM-001',
      title: 'แผนตรวจเช็คระบบไฮดรอลิกประจำเดือน',
      machineName: 'เครื่องปั๊มขึ้นรูปไฮดรอลิก 500 ตัน (MC-002)',
      technician: 'ทีมวิศวกรรม/เครื่องกล',
      actionTaken: 'ผ่านการตรวจเช็ค 4/4 รายการ แรงดันไฮดรอลิกปกติ 180 Bar',
      dateTime: '21/08/2569 11:30'
    }
  };

  const currentCompiledPreview = compileTelegramHtml(previewEventType, sampleSimulatorData[previewEventType]);

  // Filtered Logs
  const filteredLogs = notificationLogs.filter(log => {
    const matchChannel = logFilterChannel === 'all' || log.channel === logFilterChannel;
    const matchQuery = !logSearchQuery || 
      (log.workOrderId && log.workOrderId.toLowerCase().includes(logSearchQuery.toLowerCase())) ||
      log.recipient.toLowerCase().includes(logSearchQuery.toLowerCase()) ||
      log.eventType.toLowerCase().includes(logSearchQuery.toLowerCase());
    return matchChannel && matchQuery;
  });

  return (
    <div className="space-y-6 pb-16 font-sans text-xs" id="notification-gateway-settings-view">
      
      {/* Alert Banner */}
      {activeAlert && (
        <div className={`p-4 rounded-md border flex items-center justify-between shadow-xs transition-all ${
          activeAlert.type === 'success' 
            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
            : 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200'
        }`}>
          <div className="flex items-center gap-2.5">
            {activeAlert.type === 'success' ? <CheckCircle className="h-5 w-5 text-emerald-500" /> : <AlertTriangle className="h-5 w-5 text-red-500" />}
            <span className="font-semibold">{activeAlert.msg}</span>
          </div>
          <button onClick={() => setActiveAlert(null)} className="text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-lg p-5 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 bg-blue-500 text-white rounded font-mono font-bold text-xs">GATEWAY</span>
            <h1 className="text-lg font-bold text-gray-800 dark:text-zinc-100 tracking-tight">ศูนย์ควบคุมการแจ้งเตือน (Notification Gateway)</h1>
          </div>
          <p className="text-gray-500 dark:text-zinc-400 text-xs">
            เชื่อมต่อการแจ้งเตือนงานซ่อมและใบงานอัตโนมัติไปยังกลุ่ม <b>Telegram</b>, <b>LINE Notify / Flex Message</b> และ <b>Email SMTP</b>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className={`px-3 py-1.5 rounded-full border text-[11px] font-bold flex items-center gap-1.5 ${
            telegramConfig.isEnabled 
              ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300' 
              : 'bg-gray-100 dark:bg-zinc-700 border-gray-200 dark:border-zinc-600 text-gray-500 dark:text-zinc-400'
          }`}>
            <span className={`h-2 w-2 rounded-full ${telegramConfig.isEnabled ? 'bg-blue-500 animate-pulse' : 'bg-gray-400'}`}></span>
            Telegram: {telegramConfig.isEnabled ? 'Active' : 'Disabled'}
          </div>

          <div className={`px-3 py-1.5 rounded-full border text-[11px] font-bold flex items-center gap-1.5 ${
            lineConfig.isEnabled 
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300' 
              : 'bg-gray-100 dark:bg-zinc-700 border-gray-200 dark:border-zinc-600 text-gray-500 dark:text-zinc-400'
          }`}>
            <span className={`h-2 w-2 rounded-full ${lineConfig.isEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`}></span>
            LINE: {lineConfig.isEnabled ? 'Active' : 'Disabled'}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 rounded-t-lg px-3 pt-2 gap-1 overflow-x-auto">
        <button
          onClick={() => setActiveTab('telegram')}
          className={`flex items-center gap-2 px-4 py-2.5 font-bold text-xs border-b-2 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'telegram'
              ? 'border-blue-500 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/20'
              : 'border-transparent text-gray-600 dark:text-zinc-400 hover:text-gray-800 dark:hover:text-zinc-200'
          }`}
        >
          <Bot className="h-4 w-4 text-blue-500" />
          📱 Telegram Gateway
          {telegramConfig.isEnabled && <span className="h-1.5 w-1.5 rounded-full bg-blue-500"></span>}
        </button>

        <button
          onClick={() => setActiveTab('line')}
          className={`flex items-center gap-2 px-4 py-2.5 font-bold text-xs border-b-2 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'line'
              ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20'
              : 'border-transparent text-gray-600 dark:text-zinc-400 hover:text-gray-800 dark:hover:text-zinc-200'
          }`}
        >
          <MessageSquare className="h-4 w-4 text-emerald-500" />
          🟢 LINE Gateway
          {lineConfig.isEnabled && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>}
        </button>

        <button
          onClick={() => setActiveTab('email')}
          className={`flex items-center gap-2 px-4 py-2.5 font-bold text-xs border-b-2 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'email'
              ? 'border-amber-500 text-amber-600 dark:text-amber-400 bg-amber-50/50 dark:bg-amber-950/20'
              : 'border-transparent text-gray-600 dark:text-zinc-400 hover:text-gray-800 dark:hover:text-zinc-200'
          }`}
        >
          <Mail className="h-4 w-4 text-amber-500" />
          ✉️ Email SMTP
        </button>

        <button
          onClick={() => setActiveTab('events')}
          className={`flex items-center gap-2 px-4 py-2.5 font-bold text-xs border-b-2 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'events'
              ? 'border-purple-500 text-purple-600 dark:text-purple-400 bg-purple-50/50 dark:bg-purple-950/20'
              : 'border-transparent text-gray-600 dark:text-zinc-400 hover:text-gray-800 dark:hover:text-zinc-200'
          }`}
        >
          <CheckSquare className="h-4 w-4 text-purple-500" />
          ⚙️ Event Toggles (เลือกเหตุการณ์)
        </button>

        <button
          onClick={() => setActiveTab('logs')}
          className={`flex items-center gap-2 px-4 py-2.5 font-bold text-xs border-b-2 transition whitespace-nowrap cursor-pointer ${
            activeTab === 'logs'
              ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400 bg-cyan-50/50 dark:bg-cyan-950/20'
              : 'border-transparent text-gray-600 dark:text-zinc-400 hover:text-gray-800 dark:hover:text-zinc-200'
          }`}
        >
          <History className="h-4 w-4 text-cyan-500" />
          📋 Notification Logs ({notificationLogs.length})
        </button>
      </div>

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* Left Column: Tab Config Forms */}
        <div className="lg:col-span-7 space-y-6">

          {/* TAB 1: TELEGRAM GATEWAY */}
          {activeTab === 'telegram' && (
            <div className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-lg p-5 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-gray-150 dark:border-zinc-700 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-blue-500 text-white rounded-lg shadow-xs">
                    <Bot className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-gray-800 dark:text-zinc-100">ตั้งค่า Telegram Notification Gateway</h2>
                    <p className="text-[11px] text-gray-500 dark:text-zinc-400">ส่งการแจ้งเตือนงานซ่อมและใบงานอัตโนมัติเข้ากลุ่ม Telegram</p>
                  </div>
                </div>

                {/* Enable Switch */}
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <span className="text-xs font-bold text-gray-700 dark:text-zinc-300">
                    {tgEnabled ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                  </span>
                  <input
                    type="checkbox"
                    checked={tgEnabled}
                    onChange={(e) => setTgEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-zinc-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {/* Bot Info Status Banner */}
              <div className="p-3.5 rounded-lg border bg-blue-50/50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800 flex items-start gap-3">
                <Info className="h-4.5 w-4.5 text-blue-500 shrink-0 mt-0.5" />
                <div className="text-[11px] space-y-1 text-gray-600 dark:text-zinc-300">
                  <p className="font-bold text-blue-700 dark:text-blue-300">คำแนะนำการตั้งค่า Telegram Bot:</p>
                  <ol className="list-decimal pl-4 space-y-0.5 text-gray-600 dark:text-zinc-400">
                    <li>สร้าง Bot ใหม่ผ่านทาง <b>@BotFather</b> บน Telegram เพื่อรับ <code>Bot Token</code></li>
                    <li>ดึงบอทเข้ากลุ่มที่ต้องการรับการแจ้งเตือน และตั้งให้เป็น <b>Admin</b> ในกลุ่ม</li>
                    <li>ใส่ <b>Group Chat ID</b> (เช่น <code>-100xxxxxxxxxx</code> หรือ <code>@group_username</code>)</li>
                    <li>กดปุ่ม <b>"ทดสอบส่ง Telegram"</b> ด้านล่างเพื่อยืนยันการเชื่อมต่อ</li>
                  </ol>
                </div>
              </div>

              <form onSubmit={handleSaveTelegram} className="space-y-4">
                {/* Bot Token Field */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                    Telegram Bot Token <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showTgToken ? "text" : "password"}
                      value={tgBotToken}
                      onChange={(e) => setTgBotToken(e.target.value)}
                      placeholder="e.g. 7123456789:AAFlmN7-xYzAbCdEfGhIjKlMnOpQrStUvWx"
                      className="w-full pl-3 pr-10 py-2 border border-gray-300 dark:border-zinc-600 rounded-md bg-white dark:bg-zinc-900 font-mono text-xs text-gray-800 dark:text-zinc-200 focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowTgToken(!showTgToken)}
                      className="absolute right-2.5 top-2.5 text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200"
                    >
                      {showTgToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="text-[10px] text-gray-400 mt-1">โทเค็นได้รับการปกป้องผ่าน Backend Proxy ปลอดภัย ไม่เปิดเผยใน Client</p>
                </div>

                {/* Group Chat ID & Group Name */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                      Telegram Group Chat ID <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={tgChatId}
                      onChange={(e) => setTgChatId(e.target.value)}
                      placeholder="e.g. -1002345678901 or @my_cmms_group"
                      className="w-full px-3 py-2 border border-gray-300 dark:border-zinc-600 rounded-md bg-white dark:bg-zinc-900 font-mono text-xs text-gray-800 dark:text-zinc-200 focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                      ชื่อกลุ่ม / ห้องรับข้อความ (Group Name)
                    </label>
                    <input
                      type="text"
                      value={tgGroupName}
                      onChange={(e) => setTgGroupName(e.target.value)}
                      placeholder="e.g. ทีมวิศวกรรมซ่อมบำรุง โรงงาน 1"
                      className="w-full px-3 py-2 border border-gray-300 dark:border-zinc-600 rounded-md bg-white dark:bg-zinc-900 text-xs text-gray-800 dark:text-zinc-200 focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>
                </div>

                {/* Status Badges */}
                <div className="grid grid-cols-2 gap-3 p-3 bg-gray-50 dark:bg-zinc-900/60 rounded-md border border-gray-150 dark:border-zinc-700 text-[11px]">
                  <div>
                    <span className="text-gray-500 dark:text-zinc-400 block">สถานะการเชื่อมต่อ:</span>
                    <span className="font-bold flex items-center gap-1.5 mt-0.5">
                      {telegramConfig.lastStatus === 'connected' ? (
                        <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <CheckCircle className="h-3.5 w-3.5" /> พร้อมใช้งาน (Connected)
                        </span>
                      ) : (
                        <span className="text-gray-500 dark:text-zinc-400">ยังไม่ได้รับการทดสอบ</span>
                      )}
                    </span>
                  </div>

                  <div>
                    <span className="text-gray-500 dark:text-zinc-400 block">ชื่อบอทที่เชื่อมต่อ:</span>
                    <span className="font-mono font-bold text-blue-600 dark:text-blue-400 mt-0.5 block">
                      {telegramConfig.botUsername ? `@${telegramConfig.botUsername}` : 'ยังไม่ระบุ'}
                    </span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleTestTelegram}
                    disabled={testingTelegram}
                    className="px-4 py-2 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-700 hover:bg-blue-100 rounded-md font-bold text-xs flex items-center gap-2 cursor-pointer transition disabled:opacity-50"
                  >
                    {testingTelegram ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" /> กำลังตรวจสอบและส่งทดสอบ...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" /> 🧪 ทดสอบส่ง Telegram (Test)
                      </>
                    )}
                  </button>

                  <button
                    type="submit"
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-bold text-xs flex items-center gap-2 shadow-xs transition cursor-pointer"
                  >
                    <Check className="h-4 w-4" /> บันทึกการตั้งค่า Telegram
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 2: LINE GATEWAY */}
          {activeTab === 'line' && (
            <div className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-lg p-5 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-gray-150 dark:border-zinc-700 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-emerald-500 text-white rounded-lg shadow-xs">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-gray-800 dark:text-zinc-100">ตั้งค่า LINE Gateway (Messaging API Flex Message)</h2>
                    <p className="text-[11px] text-gray-500 dark:text-zinc-400">ส่งการ์ดแจ้งเตือนงานซ่อมและใบงานเข้าไลน์ส่วนตัวหรือกลุ่ม LINE ด้วย Flex Bubble</p>
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <span className="text-xs font-bold text-gray-700 dark:text-zinc-300">
                    {lineEnabled ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                  </span>
                  <input
                    type="checkbox"
                    checked={lineEnabled}
                    onChange={(e) => setLineEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-zinc-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              {/* LINE Messaging API Banner */}
              <div className="p-3 rounded-lg border bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800 text-[11px] text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
                <CheckCircle className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">LINE Messaging API (Flex Message):</span> ระบบส่งการ์ดแจ้งเตือนแบบ Rich Flex Bubble ผ่าน Official Account (ระบบยกเลิก LINE Notify เดิมแล้ว 100%)
                </div>
              </div>

              <form onSubmit={handleSaveLine} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                    Channel Access Token (Long-lived) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="password"
                    value={channelAccessToken}
                    onChange={(e) => setChannelAccessToken(e.target.value)}
                    placeholder="e.g. eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                    className="w-full px-3 py-2 border border-gray-300 dark:border-zinc-600 rounded-md bg-white dark:bg-zinc-900 font-mono text-xs text-gray-800 dark:text-zinc-200 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                  <p className="text-[10px] text-gray-400 mt-1">รับได้จาก LINE Developers Console &gt; Messaging API &gt; Channel access token</p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                    Destination User ID หรือ Group ID (to) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={toUserIdOrGroupId}
                    onChange={(e) => setToUserIdOrGroupId(e.target.value)}
                    placeholder="e.g. U1234567890abcdef... หรือ C1234567890abcdef..."
                    className="w-full px-3 py-2 border border-gray-300 dark:border-zinc-600 rounded-md bg-white dark:bg-zinc-900 font-mono text-xs text-gray-800 dark:text-zinc-200 focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={testLineDispatch}
                    disabled={sendingLineTest}
                    className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 rounded-md font-bold text-xs flex items-center gap-2 cursor-pointer transition disabled:opacity-50"
                  >
                    {sendingLineTest ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" /> กำลังส่งทดสอบ LINE...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" /> 🧪 ทดสอบส่ง LINE Flex (Test)
                      </>
                    )}
                  </button>

                  <button
                    type="submit"
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md font-bold text-xs flex items-center gap-2 shadow-xs transition cursor-pointer"
                  >
                    <Check className="h-4 w-4" /> บันทึกการตั้งค่า LINE
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 3: EMAIL SMTP GATEWAY */}
          {activeTab === 'email' && (
            <div className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-lg p-5 shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-gray-150 dark:border-zinc-700 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-amber-500 text-white rounded-lg shadow-xs">
                    <Mail className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-gray-800 dark:text-zinc-100">ตั้งค่าระบบ Email SMTP Gateway</h2>
                    <p className="text-[11px] text-gray-500 dark:text-zinc-400">ส่งอีเมลสรุปใบงานและรายงานเหตุฉุกเฉินไปยังผู้บริหาร</p>
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <span className="text-xs font-bold text-gray-700 dark:text-zinc-300">
                    {emailEnabled ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                  </span>
                  <input
                    type="checkbox"
                    checked={emailEnabled}
                    onChange={(e) => setEmailEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-zinc-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>

              <form onSubmit={handleSaveEmail} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                      SMTP Host Server
                    </label>
                    <input
                      type="text"
                      value={smtpSrvr}
                      onChange={(e) => setSmtpSrvr(e.target.value)}
                      placeholder="e.g. smtp.office365.com or smtp.gmail.com"
                      className="w-full px-3 py-2 border border-gray-300 dark:border-zinc-600 rounded-md bg-white dark:bg-zinc-900 text-xs text-gray-800 dark:text-zinc-200 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                      Port (TLS/SSL)
                    </label>
                    <input
                      type="number"
                      value={smtpPrt}
                      onChange={(e) => setSmtpPrt(e.target.value)}
                      placeholder="587"
                      className="w-full px-3 py-2 border border-gray-300 dark:border-zinc-600 rounded-md bg-white dark:bg-zinc-900 text-xs text-gray-800 dark:text-zinc-200 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                    Sender Email
                  </label>
                  <input
                    type="email"
                    value={sndrEm}
                    onChange={(e) => setSndrEm(e.target.value)}
                    placeholder="mms-alert@mms-smartfactory.co.th"
                    className="w-full px-3 py-2 border border-gray-300 dark:border-zinc-600 rounded-md bg-white dark:bg-zinc-900 text-xs text-gray-800 dark:text-zinc-200 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1">
                    Recipient Emails (คั่นด้วยจุลภาค)
                  </label>
                  <input
                    type="text"
                    value={rcptEm}
                    onChange={(e) => setRcptEm(e.target.value)}
                    placeholder="eng-lead@mms-smartfactory.co.th, plant-manager@mms-smartfactory.co.th"
                    className="w-full px-3 py-2 border border-gray-300 dark:border-zinc-600 rounded-md bg-white dark:bg-zinc-900 text-xs text-gray-800 dark:text-zinc-200 outline-none"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-md font-bold text-xs flex items-center gap-2 shadow-xs transition cursor-pointer"
                  >
                    <Check className="h-4 w-4" /> บันทึกการตั้งค่า Email
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 4: EVENT TOGGLES */}
          {activeTab === 'events' && (
            <div className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-lg p-5 shadow-xs space-y-4">
              <div className="border-b border-gray-150 dark:border-zinc-700 pb-3">
                <h2 className="text-sm font-bold text-gray-800 dark:text-zinc-100 flex items-center gap-2">
                  <CheckSquare className="h-4.5 w-4.5 text-purple-500" />
                  เลือกเหตุการณ์ที่ต้องการส่งการแจ้งเตือน (Event Toggles)
                </h2>
                <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                  กำหนดว่าเหตุการณ์ใดในระบบ CMMS จะทำการส่งข้อความไปยัง Telegram และ LINE
                </p>
              </div>

              <div className="space-y-3">
                {[
                  {
                    key: 'onWorkOrderCreated' as const,
                    title: '1. เปิดใบแจ้งซ่อม / สร้าง Work Order ใหม่',
                    desc: 'ส่งการแจ้งเตือนทันทีเมื่อมีการบันทึกใบแจ้งซ่อมหรือสร้างใบสั่งซ่อมใหม่',
                    icon: '🚨',
                    badge: 'Critical & Normal'
                  },
                  {
                    key: 'onTechnicianAssigned' as const,
                    title: '2. มอบหมายช่างซ่อมบำรุง',
                    desc: 'ส่งการแจ้งเตือนเมื่อมีการระบุหรือเปลี่ยนช่างผู้รับผิดชอบงาน',
                    icon: '🔧',
                    badge: 'Assignment'
                  },
                  {
                    key: 'onStatusChanged' as const,
                    title: '3. เปลี่ยนสถานะงานซ่อม',
                    desc: 'ส่งการแจ้งเตือนทุกครั้งที่เปลี่ยนสถานะ (เช่น รอรับงาน ➔ รับงานแล้ว ➔ กำลังซ่อม ➔ รออะไหล่ ➔ ซ่อมเสร็จ)',
                    icon: '🔄',
                    badge: 'Status Pipeline'
                  },
                  {
                    key: 'onCommentAdded' as const,
                    title: '4. เพิ่มความคิดเห็น / บันทึกข้อความการซ่อม',
                    desc: 'ส่งการแจ้งเตือนเมื่อช่างหรือหัวหน้างานเพิ่มบันทึกข้อความในใบงาน',
                    icon: '💬',
                    badge: 'Work Log'
                  },
                  {
                    key: 'onPhotoAdded' as const,
                    title: '5. เพิ่มรูปภาพและเอกสารแนบ',
                    desc: 'ส่งภาพถ่ายงานซ่อมและคำอธิบายไปยัง Telegram โดยอัตโนมัติ',
                    icon: '📸',
                    badge: 'Attachments'
                  },
                  {
                    key: 'onWorkOrderClosed' as const,
                    title: '6. ปิดงานซ่อม (Work Order Summary)',
                    desc: 'ส่งสรุปผลการซ่อมบำรุงพร้อมค่าใช้จ่าย ค่าอะไหล่ เวลาที่ใช้ และสถานะเครื่องจักร',
                    icon: '✅',
                    badge: 'Cost & Close'
                  },
                  {
                    key: 'onPmDone' as const,
                    title: '7. แผนบำรุงรักษาเชิงป้องกัน (PM) สำเร็จ',
                    desc: 'ส่งการแจ้งเตือนเมื่อการตรวจเช็คตามรอบแผน PM เสร็จสิ้นครบถ้วน',
                    icon: '🛡️',
                    badge: 'PM Schedule'
                  },
                  {
                    key: 'onBreakdownCritical' as const,
                    title: '8. แจ้งเหตุเครื่องจักรชำรุดวิกฤต (Critical Breakdown)',
                    desc: 'ส่งสัญญาณด่วนพิเศษเมื่อเครื่องจักรหลักของสายการผลิตหยุดทำงานฉุกเฉิน',
                    icon: '⚡',
                    badge: 'Emergency'
                  }
                ].map((item) => (
                  <div
                    key={item.key}
                    onClick={() => toggleEventSetting(item.key)}
                    className={`p-3 rounded-lg border flex items-center justify-between cursor-pointer transition ${
                      eventSettings[item.key]
                        ? 'bg-purple-50/50 dark:bg-purple-950/20 border-purple-200 dark:border-purple-800/60'
                        : 'bg-gray-50/40 dark:bg-zinc-850 border-gray-200 dark:border-zinc-700 opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-xl">{item.icon}</span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-gray-800 dark:text-zinc-100 text-xs">{item.title}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-150 dark:bg-zinc-700 text-gray-600 dark:text-zinc-300 font-mono">
                            {item.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-500 dark:text-zinc-400 mt-0.5">{item.desc}</p>
                      </div>
                    </div>

                    <div className={`h-5 w-5 rounded flex items-center justify-center border transition ${
                      eventSettings[item.key]
                        ? 'bg-purple-600 border-purple-600 text-white'
                        : 'border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-800'
                    }`}>
                      {eventSettings[item.key] && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: NOTIFICATION LOGS */}
          {activeTab === 'logs' && (
            <div className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-lg p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-gray-150 dark:border-zinc-700 pb-3">
                <div>
                  <h2 className="text-sm font-bold text-gray-800 dark:text-zinc-100 flex items-center gap-2">
                    <History className="h-4.5 w-4.5 text-cyan-500" />
                    ประวัติการส่งการแจ้งเตือน (Notification Logs)
                  </h2>
                  <p className="text-[11px] text-gray-500 dark:text-zinc-400">บันทึกผลการส่งข้อความย้อนหลังทุกช่องทาง</p>
                </div>

                {/* Filters */}
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <select
                    value={logFilterChannel}
                    onChange={(e) => setLogFilterChannel(e.target.value as any)}
                    className="px-2 py-1 border border-gray-300 dark:border-zinc-600 rounded bg-white dark:bg-zinc-900 text-xs text-gray-700 dark:text-zinc-300"
                  >
                    <option value="all">ทุกช่องทาง</option>
                    <option value="telegram">Telegram</option>
                    <option value="line">LINE</option>
                    <option value="email">Email</option>
                  </select>

                  <input
                    type="text"
                    placeholder="ค้นหาใบงาน/ปลายทาง..."
                    value={logSearchQuery}
                    onChange={(e) => setLogSearchQuery(e.target.value)}
                    className="px-2 py-1 border border-gray-300 dark:border-zinc-600 rounded bg-white dark:bg-zinc-900 text-xs text-gray-700 dark:text-zinc-300"
                  />
                </div>
              </div>

              {filteredLogs.length === 0 ? (
                <div className="p-8 text-center text-gray-400 dark:text-zinc-500 text-xs space-y-2">
                  <History className="h-8 w-8 mx-auto opacity-40" />
                  <p>ยังไม่มีบันทึกประวัติการส่งการแจ้งเตือนในระบบ</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-gray-200 dark:border-zinc-700 text-gray-500 dark:text-zinc-400 bg-gray-50 dark:bg-zinc-850">
                        <th className="py-2 px-3">เวลา</th>
                        <th className="py-2 px-3">ช่องทาง</th>
                        <th className="py-2 px-3">เหตุการณ์</th>
                        <th className="py-2 px-3">ใบงาน</th>
                        <th className="py-2 px-3">ปลายทาง</th>
                        <th className="py-2 px-3 text-center">สถานะ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-zinc-750">
                      {filteredLogs.slice(0, 30).map((log) => (
                        <tr key={log.id} className="hover:bg-gray-50/70 dark:hover:bg-zinc-750/50">
                          <td className="py-2.5 px-3 font-mono text-[11px] text-gray-500 dark:text-zinc-400 whitespace-nowrap">
                            {new Date(log.sentAt).toLocaleString('th-TH')}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                              log.channel === 'telegram'
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                                : log.channel === 'line'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            }`}>
                              {log.channel.toUpperCase()}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-medium text-gray-700 dark:text-zinc-300">
                            {log.eventType}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-gray-600 dark:text-zinc-400">
                            {log.workOrderId || '-'}
                          </td>
                          <td className="py-2.5 px-3 text-gray-600 dark:text-zinc-400 truncate max-w-[120px]">
                            {log.recipient}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {log.status === 'success' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold text-[10px]">
                                <Check className="h-3.5 w-3.5" /> สำเร็จ
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-bold text-[10px]" title={log.errorMessage}>
                                <AlertTriangle className="h-3.5 w-3.5" /> ล้มเหลว
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

        </div>

        {/* Right Column: Live Interactive Chat Simulator (Telegram & LINE) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 rounded-lg p-5 shadow-xs space-y-4 sticky top-20">
            <div className="flex items-center justify-between border-b border-gray-150 dark:border-zinc-700 pb-3">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4.5 w-4.5 text-blue-500" />
                <h3 className="font-bold text-gray-800 dark:text-zinc-100 text-xs">
                  จำลองการแสดงผลข้อความจริง (Live Simulator)
                </h3>
              </div>

              {/* Platform Switch */}
              <div className="flex bg-gray-100 dark:bg-zinc-900 p-0.5 rounded-md text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setPreviewPlatform('telegram')}
                  className={`px-2.5 py-1 rounded transition cursor-pointer ${
                    previewPlatform === 'telegram'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-gray-600 dark:text-zinc-400 hover:text-gray-900'
                  }`}
                >
                  Telegram
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPlatform('line')}
                  className={`px-2.5 py-1 rounded transition cursor-pointer ${
                    previewPlatform === 'line'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-gray-600 dark:text-zinc-400 hover:text-gray-900'
                  }`}
                >
                  LINE
                </button>
              </div>
            </div>

            {/* Event Selector in Simulator */}
            <div>
              <label className="block text-[11px] font-bold text-gray-600 dark:text-zinc-400 mb-1">
                เลือกเหตุการณ์จำลอง (Simulate Event):
              </label>
              <select
                value={previewEventType}
                onChange={(e) => setPreviewEventType(e.target.value as any)}
                className="w-full px-3 py-1.5 border border-gray-300 dark:border-zinc-600 rounded-md bg-white dark:bg-zinc-900 text-xs text-gray-800 dark:text-zinc-200 outline-none"
              >
                <option value="work_order_created">1. เปิดใบแจ้งซ่อมใหม่ (Work Order Created)</option>
                <option value="technician_assigned">2. มอบหมายช่าง (Technician Assigned)</option>
                <option value="status_changed">3. เปลี่ยนสถานะงานซ่อม (Status Changed)</option>
                <option value="comment_added">4. เพิ่มความคิดเห็นในใบงาน (Comment Added)</option>
                <option value="photo_added">5. เพิ่มรูปภาพการซ่อม (Photo Added)</option>
                <option value="work_order_closed">6. ปิดงานซ่อมและสรุปค่าใช้จ่าย (Work Order Closed)</option>
                <option value="pm_done">7. แผน PM สำเร็จ (PM Done)</option>
              </select>
            </div>

            {/* TELEGRAM PHONE CONTAINER PREVIEW */}
            {previewPlatform === 'telegram' ? (
              <div className="bg-[#0f1922] text-[#e1eaf1] rounded-xl border border-gray-800 p-3 shadow-md font-sans">
                {/* Chat Top Bar */}
                <div className="flex items-center justify-between border-b border-gray-800/80 pb-2 mb-3">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-full bg-gradient-to-tr from-blue-600 to-cyan-400 flex items-center justify-center text-white font-bold text-xs shadow-xs">
                      C
                    </div>
                    <div>
                      <div className="font-bold text-[12px] text-white leading-tight">
                        {tgGroupName || 'กลุ่มแจ้งเตือนซ่อมบำรุง CMMS'}
                      </div>
                      <div className="text-[10px] text-[#6c7883]">
                        {telegramConfig.botUsername ? `@${telegramConfig.botUsername} bot` : 'ideva_cmms_bot'}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded font-mono">
                    Telegram HTML
                  </span>
                </div>

                {/* Telegram Message Bubble */}
                <div className="bg-[#182533] rounded-lg p-3.5 border border-[#233547] text-xs space-y-2.5 shadow-sm">
                  {/* Optional Image */}
                  {(previewEventType === 'work_order_created' || previewEventType === 'photo_added') && previewImage && (
                    <div className="rounded overflow-hidden border border-[#2a3e52]">
                      <img
                        src={previewImage}
                        alt="Preview Machine"
                        className="w-full h-32 object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  )}

                  {/* Message Content formatted */}
                  <div 
                    className="text-[11.5px] leading-relaxed text-[#d7e4ef] whitespace-pre-wrap font-sans"
                    dangerouslySetInnerHTML={{ __html: currentCompiledPreview.text }}
                  />

                  {/* Action Inline Keyboard Buttons */}
                  {currentCompiledPreview.replyMarkup?.inline_keyboard && (
                    <div className="space-y-1 pt-1">
                      {currentCompiledPreview.replyMarkup.inline_keyboard.map((row: any[], rIdx: number) => (
                        <div key={rIdx} className="grid grid-cols-2 gap-1.5">
                          {row.map((btn: any, bIdx: number) => (
                            <div
                              key={bIdx}
                              className="py-1.5 px-2 bg-[#2b5278] hover:bg-[#34608c] text-white rounded text-center font-bold text-[10.5px] flex items-center justify-center gap-1 shadow-xs transition cursor-default"
                            >
                              <span>{btn.text}</span>
                              <ExternalLink className="h-3 w-3 opacity-70" />
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Telegram Bubble Timestamp */}
                  <div className="flex justify-end items-center gap-1 text-[9px] text-[#6c7883] pt-1">
                    <span>14:45</span>
                    <span className="text-cyan-400 font-bold">✓✓</span>
                  </div>
                </div>
              </div>
            ) : (
              /* LINE PHONE CONTAINER PREVIEW */
              <div className="bg-[#849ebf] text-gray-800 rounded-xl border border-gray-400/40 p-3 shadow-md font-sans">
                {/* Chat Top Bar */}
                <div className="flex items-center justify-between border-b border-black/10 pb-2 mb-3 bg-white/20 -mx-3 -mt-3 p-2.5 rounded-t-xl text-white">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-full bg-[#06c755] flex items-center justify-center text-white font-bold text-xs shadow-xs">
                      L
                    </div>
                    <div>
                      <div className="font-bold text-[12px] leading-tight">
                        {lineGrp || 'กลุ่มไลน์ช่างซ่อมบำรุง'}
                      </div>
                      <div className="text-[10px] text-white/80">LINE Messaging Channel</div>
                    </div>
                  </div>
                  <span className="text-[10px] bg-white/30 text-white px-2 py-0.5 rounded font-mono">
                    LINE Flex
                  </span>
                </div>

                {/* LINE Flex Bubble */}
                <div className="bg-white rounded-2xl overflow-hidden shadow-lg border border-gray-200 text-xs">
                  {/* Flex Header */}
                  <div className="bg-gradient-to-r from-red-500 to-orange-500 p-3 text-white">
                    <div className="text-[10px] tracking-wider uppercase font-bold text-white/90">
                      🚨 CMMS MAINTENANCE ALERT
                    </div>
                    <div className="text-sm font-black mt-0.5">
                      {previewEventType === 'work_order_created' ? 'แจ้งซ่อมเครื่องจักรใหม่' : 'อัปเดตงานซ่อมบำรุง'}
                    </div>
                  </div>

                  {/* Flex Body */}
                  <div className="p-3 space-y-2 text-[11px] text-gray-700">
                    <div className="flex justify-between border-b border-gray-100 pb-1.5">
                      <span className="text-gray-400">เลขที่ใบงาน:</span>
                      <span className="font-mono font-bold text-blue-600">WO-2026-00125</span>
                    </div>
                    <div className="flex justify-between border-b border-gray-100 pb-1.5">
                      <span className="text-gray-400">เครื่องจักร:</span>
                      <span className="font-bold text-gray-800">เครื่องกลึง CNC Lathe A3</span>
                    </div>
                    <div className="flex justify-between border-b border-gray-100 pb-1.5">
                      <span className="text-gray-400">อาการเสีย:</span>
                      <span className="font-medium text-red-600">พัดลมระบายความร้อนแกนขับหยุดทำงาน</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">ผู้รับผิดชอบ:</span>
                      <span className="font-bold text-emerald-700">วิชัย ใจดี</span>
                    </div>
                  </div>

                  {/* Flex Footer Button */}
                  <div className="p-2.5 bg-gray-50 border-t border-gray-100">
                    <button className="w-full py-1.5 bg-[#06c755] text-white rounded-lg font-bold text-[11px] shadow-xs">
                      เปิดดูใบงานในระบบ CMMS
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

      </div>

    </div>
  );
}
