/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TelegramConfig } from '../types';

export interface TelegramNotificationData {
  title?: string;
  orderNo?: string;
  requestId?: string;
  machineName?: string;
  machineCode?: string;
  location?: string;
  priority?: string;
  symptom?: string;
  requester?: string;
  technician?: string;
  assigner?: string;
  oldStatus?: string;
  newStatus?: string;
  actionTaken?: string;
  cause?: string;
  causeAnalysis?: string;
  solutionDetails?: string;
  repairResult?: string;
  machineStatus?: string;
  totalCost?: number;
  spareCost?: number;
  totalSpareCost?: number;
  laborCost?: number;
  otherCost?: number;
  manHours?: number;
  startTime?: string;
  endTime?: string;
  usedPartsSummary?: string;
  sparePartsList?: Array<{ name: string; quantity: number; unitPrice?: number; unit?: string }>;
  commentAuthor?: string;
  commentText?: string;
  photoCaption?: string;
  notes?: string;
  imageUrl?: string;
  dateTime?: string;
  appUrl?: string;
}

const DEFAULT_APP_URL = 'https://ais-pre-advgn7dllexqgd4y4kka6e-185445953068.asia-east1.run.app';

/**
 * Helper to escape HTML characters safely for Telegram parse_mode: 'HTML'
 */
export function escapeHtml(str: string | undefined): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Compiles a rich, enterprise-grade HTML formatted Telegram message based on the event type
 */
export function compileTelegramHtml(
  eventType: 
    | 'work_order_created' 
    | 'breakdown' 
    | 'technician_assigned' 
    | 'status_changed' 
    | 'comment_added' 
    | 'photo_added' 
    | 'work_order_closed' 
    | 'pm_done' 
    | 'general',
  data: TelegramNotificationData
): { text: string; replyMarkup?: any } {
  const hr = '━━━━━━━━━━━━━━━━';
  const nowStr = data.dateTime || new Date().toLocaleString('th-TH');
  const targetUrl = data.appUrl || DEFAULT_APP_URL;

  let text = '';
  let inlineKeyboard: any[][] = [];

  switch (eventType) {
    case 'work_order_created':
    case 'breakdown': {
      let severityBadge = '🟢 ปกติ (Low)';
      if (data.priority === 'Critical') severityBadge = '🔴 <b>วิกฤต (Critical Alert)</b>';
      else if (data.priority === 'High') severityBadge = '🟠 <b>เร่งด่วนสูง (High)</b>';
      else if (data.priority === 'Medium') severityBadge = '🟡 <b>ปานกลาง (Medium)</b>';

      text = `🚨 <b>แจ้งซ่อมเครื่องจักรใหม่</b>\n` +
        `${hr}\n` +
        `📋 <b>เลขที่คำขอ/ใบงาน:</b> <code>${escapeHtml(data.orderNo || data.requestId || 'REQ-NEW')}</code>\n` +
        `🏭 <b>เครื่องจักร:</b> ${escapeHtml(data.machineName || 'ไม่ระบุ')} (${escapeHtml(data.machineCode || 'N/A')})\n` +
        `📍 <b>สถานที่:</b> ${escapeHtml(data.location || 'โรงงานหลัก')}\n` +
        `⚠️ <b>ความรุนแรง:</b> ${severityBadge}\n` +
        `📝 <b>อาการเสีย:</b> ${escapeHtml(data.symptom || 'รอการวินิจฉัย')}\n` +
        `👤 <b>ผู้แจ้งเหตุ:</b> ${escapeHtml(data.requester || 'เจ้าหน้าที่')}\n` +
        `🕐 <b>เวลาแจ้ง:</b> ${escapeHtml(nowStr)}\n` +
        `📌 <b>สถานะ:</b> 🟡 รอรับงาน\n` +
        `${hr}\n` +
        `⚙️ <i>ideva-os-cmms Maintenance System</i>`;

      inlineKeyboard = [
        [
          { text: '🔎 เปิดดูใบงาน', url: targetUrl },
          { text: '🔧 รับงานซ่อม', url: targetUrl }
        ]
      ];
      break;
    }

    case 'technician_assigned': {
      text = `🔧 <b>มอบหมายงานซ่อม (Technician Assigned)</b>\n` +
        `${hr}\n` +
        `📋 <b>เลขที่ใบงาน:</b> <code>${escapeHtml(data.orderNo || data.requestId || 'WO-NEW')}</code>\n` +
        `🏭 <b>เครื่องจักร:</b> ${escapeHtml(data.machineName || 'ไม่ระบุ')}\n` +
        `📍 <b>พิกัด/ไลน์:</b> ${escapeHtml(data.location || 'Factory Line')}\n` +
        `🧑‍🔧 <b>ช่างผู้รับผิดชอบ:</b> <b>${escapeHtml(data.technician || 'ทีมช่างซ่อมบำรุง')}</b>\n` +
        `👤 <b>ผู้มอบหมาย:</b> ${escapeHtml(data.assigner || 'หัวหน้างาน')}\n` +
        `🕐 <b>เวลาจ่ายงาน:</b> ${escapeHtml(nowStr)}\n` +
        `📌 <b>สถานะ:</b> 🔵 รับงานแล้ว / กำลังดำเนินการ\n` +
        `${hr}\n` +
        `⚙️ <i>ideva-os-cmms Maintenance System</i>`;

      inlineKeyboard = [
        [
          { text: '🔎 ดูรายละเอียดงาน', url: targetUrl },
          { text: '🛠️ อัปเดตการซ่อม', url: targetUrl }
        ]
      ];
      break;
    }

    case 'status_changed': {
      text = `🔄 <b>อัปเดตสถานะงานซ่อม</b>\n` +
        `${hr}\n` +
        `📋 <b>เลขที่ใบงาน:</b> <code>${escapeHtml(data.orderNo || data.requestId || 'WO-UPDATE')}</code>\n` +
        `🏭 <b>เครื่องจักร:</b> ${escapeHtml(data.machineName || 'ไม่ระบุ')}\n` +
        `📊 <b>การเปลี่ยนสถานะ:</b>\n` +
        `  <code>${escapeHtml(data.oldStatus || 'สถานะเดิม')}</code> ➔ <b><code>${escapeHtml(data.newStatus || 'สถานะใหม่')}</code></b>\n` +
        (data.actionTaken ? `📝 <b>รายละเอียด:</b> ${escapeHtml(data.actionTaken)}\n` : '') +
        (data.technician ? `👤 <b>ผู้บันทึก:</b> ${escapeHtml(data.technician)}\n` : '') +
        `🕐 <b>เวลา:</b> ${escapeHtml(nowStr)}\n` +
        `${hr}\n` +
        `⚙️ <i>ideva-os-cmms Maintenance System</i>`;

      inlineKeyboard = [
        [
          { text: '🔎 เปิดใบงานทันที', url: targetUrl }
        ]
      ];
      break;
    }

    case 'comment_added': {
      text = `💬 <b>มีความคิดเห็นใหม่ในใบงาน</b>\n` +
        `${hr}\n` +
        `📋 <b>เลขที่ใบงาน:</b> <code>${escapeHtml(data.orderNo || data.requestId || 'WO-LOG')}</code>\n` +
        `🏭 <b>เครื่องจักร:</b> ${escapeHtml(data.machineName || 'ไม่ระบุ')}\n` +
        `👤 <b>ผู้เขียน:</b> <b>${escapeHtml(data.commentAuthor || 'เจ้าหน้าที่')}</b>\n` +
        `💬 <b>ข้อความ:</b> "${escapeHtml(data.commentText || '')}"\n` +
        `🕐 <b>เวลา:</b> ${escapeHtml(nowStr)}\n` +
        `${hr}\n` +
        `⚙️ <i>ideva-os-cmms Maintenance System</i>`;

      inlineKeyboard = [
        [
          { text: '💬 ตอบกลับ / ดูบันทึก', url: targetUrl }
        ]
      ];
      break;
    }

    case 'photo_added': {
      text = `📸 <b>เพิ่มรูปภาพบันทึกการซ่อม</b>\n` +
        `${hr}\n` +
        `📋 <b>เลขที่ใบงาน:</b> <code>${escapeHtml(data.orderNo || data.requestId || 'WO-IMG')}</code>\n` +
        `🏭 <b>เครื่องจักร:</b> ${escapeHtml(data.machineName || 'ไม่ระบุ')}\n` +
        `👤 <b>ผู้อัปโหลด:</b> ${escapeHtml(data.technician || data.requester || 'ช่างเทคนิค')}\n` +
        (data.photoCaption ? `📝 <b>คำอธิบาย:</b> ${escapeHtml(data.photoCaption)}\n` : '') +
        `🕐 <b>เวลา:</b> ${escapeHtml(nowStr)}\n` +
        `${hr}\n` +
        `⚙️ <i>ideva-os-cmms Maintenance System</i>`;

      inlineKeyboard = [
        [
          { text: '🖼️ ดูรูปภาพเต็มในระบบ', url: targetUrl }
        ]
      ];
      break;
    }

    case 'work_order_closed': {
      const formattedCost = (data.totalCost !== undefined) ? `฿${data.totalCost.toLocaleString('th-TH')}` : '฿0';
      const formattedSpareCost = (data.spareCost !== undefined) ? `฿${data.spareCost.toLocaleString('th-TH')}` : '฿0';
      const formattedOtherCost = (data.otherCost !== undefined) ? `฿${data.otherCost.toLocaleString('th-TH')}` : '฿0';

      text = `✅ <b>ปิดงานซ่อมเรียบร้อย (Work Order Summary)</b>\n` +
        `${hr}\n` +
        `📋 <b>เลขที่ใบงาน:</b> <code>${escapeHtml(data.orderNo || 'WO-SUMMARY')}</code> (อ้างอิง: ${escapeHtml(data.requestId || '-')})\n` +
        `🏭 <b>เครื่องจักร:</b> ${escapeHtml(data.machineName || 'ไม่ระบุ')} (${escapeHtml(data.machineCode || 'N/A')})\n` +
        `📍 <b>สถานที่:</b> ${escapeHtml(data.location || 'Factory Zone')}\n` +
        `📝 <b>อาการเสีย:</b> ${escapeHtml(data.symptom || '-')}\n` +
        `🔎 <b>สาเหตุที่พบ:</b> ${escapeHtml(data.causeAnalysis || '-')}\n` +
        `🔧 <b>วิธีแก้ไข:</b> ${escapeHtml(data.solutionDetails || data.actionTaken || 'แก้ไขเรียบร้อย')}\n` +
        `🧑‍🔧 <b>ช่างผู้ซ่อม:</b> ${escapeHtml(data.technician || 'ทีมวิศวกรรม')}\n` +
        (data.startTime && data.endTime ? `⏱️ <b>เวลาเริ่ม-สิ้นสุด:</b> ${escapeHtml(data.startTime)} - ${escapeHtml(data.endTime)}\n` : '') +
        `⏳ <b>ระยะเวลาซ่อม:</b> ${data.manHours || 1} ชม.\n` +
        (data.usedPartsSummary ? `🔩 <b>อะไหล่ที่ใช้:</b> ${escapeHtml(data.usedPartsSummary)}\n` : '') +
        `💰 <b>ค่าอะไหล่:</b> ${formattedSpareCost}\n` +
        `💵 <b>ค่าแรง/อื่นๆ:</b> ${formattedOtherCost}\n` +
        `💎 <b>ค่าใช้จ่ายรวม:</b> <b>${formattedCost}</b>\n` +
        `🎯 <b>ผลการซ่อม:</b> <b>${escapeHtml(data.repairResult || 'กลับมาใช้งานได้ปกติ')}</b>\n` +
        `🟢 <b>สถานะเครื่องจักร:</b> ${escapeHtml(data.machineStatus || 'Operational (พร้อมใช้งาน)')}\n` +
        `${hr}\n` +
        `⚙️ <i>ideva-os-cmms Maintenance System</i>`;

      inlineKeyboard = [
        [
          { text: '📑 สรุปรายงานฉบับเต็ม', url: targetUrl }
        ]
      ];
      break;
    }

    case 'pm_done': {
      text = `🛡️ <b>บำรุงรักษาเชิงป้องกันสำเร็จ (PM Plan Completed)</b>\n` +
        `${hr}\n` +
        `📋 <b>แผนงาน:</b> <b>${escapeHtml(data.title || 'Preventive Maintenance')}</b> (รหัส: <code>${escapeHtml(data.orderNo || 'PM-001')}</code>)\n` +
        `🏭 <b>เครื่องจักร:</b> ${escapeHtml(data.machineName || 'ไม่ระบุ')}\n` +
        `🧑‍🔧 <b>ทีมงานผู้รับผิดชอบ:</b> ${escapeHtml(data.technician || 'ทีมบำรุงรักษา')}\n` +
        (data.actionTaken ? `✔️ <b>ผลการตรวจ:</b> ${escapeHtml(data.actionTaken)}\n` : '') +
        `🕐 <b>เวลาเสร็จสิ้น:</b> ${escapeHtml(nowStr)}\n` +
        `${hr}\n` +
        `⚙️ <i>ideva-os-cmms Maintenance System</i>`;

      inlineKeyboard = [
        [
          { text: '📅 ดูตารางแผน PM', url: targetUrl }
        ]
      ];
      break;
    }

    default: {
      text = `📢 <b>การแจ้งเตือนจากระบบ CMMS</b>\n` +
        `${hr}\n` +
        `หัวข้อ: <b>${escapeHtml(data.title || 'แจ้งเหตุ')}</b>\n` +
        `เวลา: ${escapeHtml(nowStr)}\n` +
        (data.symptom ? `รายละเอียด: ${escapeHtml(data.symptom)}\n` : '') +
        `${hr}\n` +
        `⚙️ <i>ideva-os-cmms</i>`;

      inlineKeyboard = [
        [
          { text: '🖥️ เข้าสู่ระบบ', url: targetUrl }
        ]
      ];
    }
  }

  return {
    text,
    replyMarkup: inlineKeyboard.length > 0 ? { inline_keyboard: inlineKeyboard } : undefined
  };
}

/**
 * Dispatches a Telegram Notification via the backend proxy
 */
export async function sendTelegramAlert(
  config: TelegramConfig,
  eventType: 
    | 'work_order_created' 
    | 'breakdown' 
    | 'technician_assigned' 
    | 'status_changed' 
    | 'comment_added' 
    | 'photo_added' 
    | 'work_order_closed' 
    | 'pm_done' 
    | 'general',
  data: TelegramNotificationData
): Promise<{ success: boolean; message: string; details?: any; attempts?: number }> {
  if (!config.isEnabled) {
    console.log('[Telegram Alert] Skipped: Telegram is disabled in configuration.');
    return { success: false, message: 'Telegram configuration is disabled' };
  }

  if (!config.botToken || !config.chatId) {
    console.warn('[Telegram Alert] Missing Bot Token or Chat ID');
    return { success: false, message: 'Missing Telegram Bot Token or Chat ID' };
  }

  try {
    const { text, replyMarkup } = compileTelegramHtml(eventType, data);

    const payload: any = {
      token: config.botToken,
      chatId: config.chatId,
      text: text,
      replyMarkup: replyMarkup
    };

    if (data.imageUrl && data.imageUrl.startsWith('http')) {
      payload.imageUrl = data.imageUrl;
    }

    console.log(`[Telegram Alert] Dispatching event "${eventType}" to Chat ID ${config.chatId}...`);
    const response = await fetch('/api/telegram-notify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const resJson = await response.json();
    if (!response.ok || !resJson.success) {
      const errMsg = resJson.error || `HTTP ${response.status}`;
      throw new Error(errMsg);
    }

    return {
      success: true,
      message: 'Telegram Notification sent successfully!',
      details: resJson.result,
      attempts: resJson.attempts || 1
    };
  } catch (err: any) {
    console.error('[Telegram Alert] Dispatch failed:', err);
    return {
      success: false,
      message: err.message || 'Network error while calling Telegram proxy'
    };
  }
}

/**
 * Tests Telegram bot connection
 */
export async function testTelegramConnection(
  token: string,
  chatId: string
): Promise<{ success: boolean; message: string; bot?: any }> {
  try {
    const response = await fetch('/api/telegram-test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ token, chatId })
    });

    const resJson = await response.json();
    if (!response.ok || !resJson.success) {
      throw new Error(resJson.error || 'Connection failed');
    }

    return {
      success: true,
      message: resJson.message || 'Telegram Connection Successful',
      bot: resJson.bot
    };
  } catch (err: any) {
    return {
      success: false,
      message: err.message || 'Telegram connection test failed'
    };
  }
}
