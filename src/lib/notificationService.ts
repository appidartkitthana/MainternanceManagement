/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TelegramConfig, LINEConfig, EmailConfig, NotificationEventSettings, NotificationLog, SystemNotification } from '../types';
import { sendTelegramAlert, TelegramNotificationData, compileTelegramHtml } from './telegramNotification';
import { sendLineAlert } from './lineNotification';
import { saveDocument } from './firebase';

export type CMMSNotificationEvent =
  | 'work_order_created'
  | 'breakdown'
  | 'technician_assigned'
  | 'status_changed'
  | 'comment_added'
  | 'photo_added'
  | 'work_order_closed'
  | 'pm_done'
  | 'general';

export interface DispatchContext {
  telegramConfig: TelegramConfig;
  lineConfig: LINEConfig;
  emailConfig: EmailConfig;
  eventSettings: NotificationEventSettings;
  addNotificationLog?: (log: NotificationLog) => void;
  triggerSystemNotification?: (title: string, message: string, type: 'info' | 'warning' | 'danger' | 'success') => void;
}

// In-memory idempotency cache (keyed by eventType + uniqueId + timestampWindow)
const recentEventsCache = new Map<string, number>();

/**
 * Checks if an event is a duplicate within a 5-second idempotency window
 */
function isDuplicateEvent(eventType: string, uniqueId?: string): boolean {
  if (!uniqueId) return false;
  const key = `${eventType}_${uniqueId}`;
  const now = Date.now();
  const lastTime = recentEventsCache.get(key);

  if (lastTime && (now - lastTime) < 5000) {
    console.warn(`[NotificationService] Idempotency blocked duplicate event: ${key}`);
    return true;
  }

  recentEventsCache.set(key, now);

  // Clean old keys periodically
  if (recentEventsCache.size > 200) {
    for (const [k, t] of recentEventsCache.entries()) {
      if (now - t > 30000) recentEventsCache.delete(k);
    }
  }

  return false;
}

/**
 * Checks if the specific event is enabled in the event settings
 */
function isEventEnabled(eventType: CMMSNotificationEvent, settings: NotificationEventSettings): boolean {
  switch (eventType) {
    case 'work_order_created':
      return settings.onWorkOrderCreated !== false;
    case 'breakdown':
      return settings.onBreakdownCritical !== false;
    case 'technician_assigned':
      return settings.onTechnicianAssigned !== false;
    case 'status_changed':
      return settings.onStatusChanged !== false;
    case 'comment_added':
      return settings.onCommentAdded !== false;
    case 'photo_added':
      return settings.onPhotoAdded !== false;
    case 'work_order_closed':
      return settings.onWorkOrderClosed !== false;
    case 'pm_done':
      return settings.onPmDone !== false;
    default:
      return true;
  }
}

/**
 * Centralized Notification Dispatcher
 * Dispatches notifications asynchronously to Telegram, LINE, and System UI without blocking UI actions.
 */
export async function dispatchCMMSNotification(
  eventType: CMMSNotificationEvent,
  data: TelegramNotificationData,
  context: DispatchContext
): Promise<{
  telegramResult?: { success: boolean; message: string };
  lineResult?: { success: boolean; message: string };
}> {
  const {
    telegramConfig,
    lineConfig,
    eventSettings,
    addNotificationLog,
    triggerSystemNotification
  } = context;

  // 1. Idempotency check
  const uniqueKey = data.orderNo || data.requestId || data.title || 'GEN';
  if (isDuplicateEvent(eventType, uniqueKey)) {
    return {
      telegramResult: { success: false, message: 'Skipped: Duplicate event ignored by idempotency filter' },
      lineResult: { success: false, message: 'Skipped: Duplicate event ignored by idempotency filter' }
    };
  }

  // 2. Check if this event type is toggled on in settings
  if (!isEventEnabled(eventType, eventSettings)) {
    console.log(`[NotificationService] Event "${eventType}" is disabled in event settings.`);
    return {
      telegramResult: { success: false, message: `Event ${eventType} is disabled in event settings` },
      lineResult: { success: false, message: `Event ${eventType} is disabled in event settings` }
    };
  }

  const results: {
    telegramResult?: { success: boolean; message: string };
    lineResult?: { success: boolean; message: string };
  } = {};

  // 3. Trigger In-App System Notification (Instant UI feedback)
  if (triggerSystemNotification) {
    let alertType: 'info' | 'warning' | 'danger' | 'success' = 'info';
    let alertTitle = data.title || 'การแจ้งเตือนงานซ่อม';
    let alertMsg = `${data.orderNo ? `[${data.orderNo}] ` : ''}${data.machineName || ''} - ${data.symptom || data.actionTaken || 'มีการอัปเดต'}`;

    if (eventType === 'breakdown' || data.priority === 'Critical') {
      alertType = 'danger';
      alertTitle = '🚨 แจ้งซ่อมด่วนวิกฤต!';
    } else if (eventType === 'work_order_closed') {
      alertType = 'success';
      alertTitle = '✅ ปิดงานซ่อมเรียบร้อย';
    } else if (eventType === 'technician_assigned') {
      alertType = 'info';
      alertTitle = '🔧 มอบหมายช่างแล้ว';
    } else if (eventType === 'status_changed') {
      alertType = 'warning';
      alertTitle = `🔄 เปลี่ยนสถานะ: ${data.newStatus || ''}`;
    }

    triggerSystemNotification(alertTitle, alertMsg, alertType);
  }

  // 4. Dispatch Telegram Notification
  if (telegramConfig && telegramConfig.isEnabled) {
    try {
      const res = await sendTelegramAlert(telegramConfig, eventType, data);
      results.telegramResult = res;

      // Log notification entry
      const logEntry: NotificationLog = {
        id: `TLG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        workOrderId: data.orderNo || data.requestId || 'N/A',
        channel: 'telegram',
        eventType,
        recipient: telegramConfig.groupName || telegramConfig.chatId || 'Telegram Group',
        message: compileTelegramHtml(eventType, data).text,
        status: res.success ? 'success' : 'failed',
        ...(res.success 
          ? { response: JSON.stringify(res.details || 'OK') } 
          : { errorMessage: res.message || 'Unknown error' }
        ),
        sentAt: new Date().toISOString(),
        retryCount: (res.attempts && res.attempts > 1) ? res.attempts - 1 : 0
      };

      if (addNotificationLog) {
        addNotificationLog(logEntry);
      }
      saveDocument('notification_logs', logEntry).catch((err) => {
        console.warn('[NotificationService] Error saving log to Firestore:', err.message);
      });
    } catch (err: any) {
      console.warn('[NotificationService] Telegram dispatch error:', err.message);
      results.telegramResult = { success: false, message: err.message };
    }
  }

  // 5. Dispatch LINE Notification (Preserving existing LINE integration)
  if (lineConfig && lineConfig.isEnabled) {
    try {
      // Map eventType to LINE event types
      let lineEventType: 'breakdown' | 'work_order_assign' | 'work_order_complete' | 'pm_done' | 'general' = 'general';
      if (eventType === 'work_order_created' || eventType === 'breakdown') lineEventType = 'breakdown';
      else if (eventType === 'technician_assigned') lineEventType = 'work_order_assign';
      else if (eventType === 'work_order_closed') lineEventType = 'work_order_complete';
      else if (eventType === 'pm_done') lineEventType = 'pm_done';

      const linePayload = {
        requestId: data.requestId,
        orderNo: data.orderNo,
        machineName: data.machineName,
        machineCode: data.machineCode,
        location: data.location,
        priority: data.priority,
        symptom: data.symptom,
        requester: data.requester,
        technician: data.technician,
        totalCost: data.totalCost,
        solution: data.solutionDetails || data.actionTaken,
        title: data.title,
        notes: data.notes
      };

      const lineRes = await sendLineAlert(lineConfig, lineEventType, linePayload);
      results.lineResult = lineRes;

      const lineLogEntry: NotificationLog = {
        id: `LIN-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        workOrderId: data.orderNo || data.requestId || 'N/A',
        channel: 'line',
        eventType,
        recipient: lineConfig.recipientGroup || 'LINE Channel',
        message: `LINE [${lineEventType}] ${data.orderNo || ''} - ${data.machineName || ''}`,
        status: lineRes.success ? 'success' : 'failed',
        ...(!lineRes.success ? { errorMessage: lineRes.message || 'Failed' } : {}),
        sentAt: new Date().toISOString(),
        retryCount: 0
      };

      if (addNotificationLog) {
        addNotificationLog(lineLogEntry);
      }
      saveDocument('notification_logs', lineLogEntry).catch((err) => {
        console.warn('[NotificationService] Error saving line log to Firestore:', err.message);
      });
    } catch (err: any) {
      console.warn('[NotificationService] LINE dispatch error:', err.message);
      results.lineResult = { success: false, message: err.message };
    }
  }

  return results;
}
