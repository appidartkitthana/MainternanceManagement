/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * CMMS Machine Registry (Master Data & Single Source of Truth)
 */

import React, { useState, useRef, useMemo, useEffect } from 'react';
import { Machine, UserRole, MachineType, Department } from '../types';
import { 
  PlusCircle, 
  Search, 
  Download, 
  Eye, 
  Upload, 
  Building2, 
  MapPin, 
  Calendar, 
  Tag, 
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Layers,
  Table as TableIcon,
  LayoutGrid,
  Edit,
  Trash2,
  AlertTriangle,
  Settings2,
  Plus,
  X
} from 'lucide-react';
import { MACHINE_CATEGORIES, DEPARTMENTS } from '../data/mockData';
import { uploadMachineImage, isMachineIdUnique } from '../lib/dbClient';

interface MachinesViewProps {
  machines: Machine[];
  setMachines: React.Dispatch<React.SetStateAction<Machine[]>>;
  departments?: Department[];
  setDepartments?: React.Dispatch<React.SetStateAction<Department[]>>;
  categories?: MachineType[];
  setCategories?: React.Dispatch<React.SetStateAction<MachineType[]>>;
  currentUserRole: UserRole;
  addAuditLog: (action: string, details: string) => void;
  triggerNotification: (title: string, message: string, type: 'info' | 'warning' | 'danger' | 'success') => void;
}

export default function MachinesView({
  machines,
  setMachines,
  departments: propDepartments,
  setDepartments: propSetDepartments,
  categories: propCategories,
  setCategories: propSetCategories,
  currentUserRole,
  addAuditLog,
  triggerNotification
}: MachinesViewProps) {
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedLeaseFilter, setSelectedLeaseFilter] = useState(''); // 'all' | 'leased' | 'owned'
  
  const [showModal, setShowModal] = useState(false);
  const [viewDetailMachine, setViewDetailMachine] = useState<Machine | null>(null);
  const [editingMachine, setEditingMachine] = useState<Machine | null>(null);
  const [deletingMachine, setDeletingMachine] = useState<Machine | null>(null);

  // Category & Department Manager Modals
  const [showCatDeptModal, setShowCatDeptModal] = useState<'category' | 'department' | null>(null);
  const [newCatName, setNewCatName] = useState('');
  const [newCatCode, setNewCatCode] = useState('');
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptCode, setNewDeptCode] = useState('');

  // Inline custom inputs in Add/Edit Machine Modal
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [isCustomDept, setIsCustomDept] = useState(false);
  const [customDeptName, setCustomDeptName] = useState('');

  // Form states - Machine Master Data
  const [machineId, setMachineId] = useState('');
  const [name, setName] = useState('');
  const [typeId, setTypeId] = useState('MT-01');
  const [departmentId, setDepartmentId] = useState('DEP-01');
  const [location, setLocation] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]); // วันที่เริ่มต้นรับความพร้อม (Ready Date)
  const [imageUrl, setImageUrl] = useState('');
  const [imagePreview, setImagePreview] = useState('');
  const [status, setStatus] = useState<'Operational' | 'Repairing' | 'Breakdown' | 'Decommissioned'>('Operational');
  
  // Leasing Option states
  const [isLeased, setIsLeased] = useState(false);
  const [currentCustomer, setCurrentCustomer] = useState('');
  const [currentSite, setCurrentSite] = useState('');
  const [rentalHistory, setRentalHistory] = useState<any[]>([]);

  // File Upload Ref
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  // Categories & Departments lookup
  const [categoriesList, setCategoriesList] = useState<MachineType[]>(() => {
    if (propCategories && propCategories.length > 0) return propCategories;
    try {
      const saved = localStorage.getItem('cmms_machine_categories');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return MACHINE_CATEGORIES;
  });

  const [departmentsList, setDepartmentsList] = useState<Department[]>(() => {
    if (propDepartments && propDepartments.length > 0) return propDepartments;
    try {
      const saved = localStorage.getItem('cmms_departments');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return DEPARTMENTS;
  });

  useEffect(() => {
    if (propCategories && propCategories.length > 0) {
      setCategoriesList(propCategories);
    }
  }, [propCategories]);

  useEffect(() => {
    if (propDepartments && propDepartments.length > 0) {
      setDepartmentsList(propDepartments);
    }
  }, [propDepartments]);

  const updateCategories = (newCats: MachineType[]) => {
    setCategoriesList(newCats);
    if (propSetCategories) propSetCategories(newCats);
    try {
      localStorage.setItem('cmms_machine_categories', JSON.stringify(newCats));
    } catch (e) {}
  };

  const updateDepartments = (newDepts: Department[]) => {
    setDepartmentsList(newDepts);
    if (propSetDepartments) propSetDepartments(newDepts);
    try {
      localStorage.setItem('cmms_departments', JSON.stringify(newDepts));
    } catch (e) {}
  };

  const getCategoryName = (tId: string) => {
    const found = categoriesList.find(c => c.id === tId);
    return found ? found.name : tId;
  };

  const getDepartmentName = (dId: string) => {
    const found = departmentsList.find(d => d.id === dId);
    return found ? found.name : dId;
  };

  // Handler to add custom category
  const handleAddCategory = () => {
    if (!newCatName.trim()) {
      alert('กรุณากรอกชื่อหมวดหมู่เครื่องจักร!');
      return;
    }
    const catCode = newCatCode.trim() || `MT-${String(categoriesList.length + 1).padStart(2, '0')}`;
    if (categoriesList.some(c => c.id.toLowerCase() === catCode.toLowerCase())) {
      alert(`รหัสหมวดหมู่นี้ "${catCode}" มีอยู่ในระบบแล้ว กรุณาระบุรหัสใหม่`);
      return;
    }
    const newCat: MachineType = {
      id: catCode,
      name: newCatName.trim(),
      code: catCode
    };
    const nextList = [...categoriesList, newCat];
    updateCategories(nextList);
    setNewCatName('');
    setNewCatCode('');
    addAuditLog('Add Machine Category', `Created machine category: ${newCat.name} (${newCat.id})`);
    triggerNotification('เพิ่มหมวดหมู่สำเร็จ', `เพิ่มหมวดหมู่ "${newCat.name}" เรียบร้อยแล้ว`, 'success');
  };

  // Handler to delete category ("ตัดรายการออก")
  const handleDeleteCategory = (catId: string, catName: string) => {
    const countUsed = machines.filter(m => m.typeId === catId).length;
    if (countUsed > 0) {
      if (!confirm(`หมวดหมู่นี้ "${catName}" มีเครื่องจักรใช้งานอยู่ ${countUsed} รายการ!\n\nคุณแน่ใจหรือไม่ว่าต้องการตัดรายการนี้ออกจากระบบ?`)) {
        return;
      }
    } else {
      if (!confirm(`คุณต้องการตัดหมวดหมู่ "${catName}" ออกจากระบบหรือไม่?`)) {
        return;
      }
    }
    const nextList = categoriesList.filter(c => c.id !== catId);
    updateCategories(nextList);
    addAuditLog('Delete Machine Category', `Removed machine category: ${catName} (${catId})`);
    triggerNotification('ตัดรายการหมวดหมู่สำเร็จ', `ตัดหมวดหมู่ "${catName}" ออกจากระบบแล้ว`, 'info');
  };

  // Handler to add custom department
  const handleAddDepartment = () => {
    if (!newDeptName.trim()) {
      alert('กรุณากรอกชื่อแผนก!');
      return;
    }
    const deptCode = newDeptCode.trim() || `DEP-${String(departmentsList.length + 1).padStart(2, '0')}`;
    if (departmentsList.some(d => d.id.toLowerCase() === deptCode.toLowerCase())) {
      alert(`รหัสแผนกนี้ "${deptCode}" มีอยู่ในระบบแล้ว กรุณาระบุรหัสใหม่`);
      return;
    }
    const newDept: Department = {
      id: deptCode,
      name: newDeptName.trim(),
      code: deptCode
    };
    const nextList = [...departmentsList, newDept];
    updateDepartments(nextList);
    setNewDeptName('');
    setNewDeptCode('');
    addAuditLog('Add Department', `Created department: ${newDept.name} (${newDept.id})`);
    triggerNotification('เพิ่มแผนกสำเร็จ', `เพิ่มแผนก "${newDept.name}" เรียบร้อยแล้ว`, 'success');
  };

  // Handler to delete department ("ตัดรายการออก")
  const handleDeleteDepartment = (deptId: string, deptName: string) => {
    const countUsed = machines.filter(m => m.departmentId === deptId).length;
    if (countUsed > 0) {
      if (!confirm(`แผนกนี้ "${deptName}" มีเครื่องจักรผูกใช้งานอยู่ ${countUsed} รายการ!\n\nคุณแน่ใจหรือไม่ว่าต้องการตัดแผนกนี้ออกจากระบบ?`)) {
        return;
      }
    } else {
      if (!confirm(`คุณต้องการตัดแผนก "${deptName}" ออกจากระบบหรือไม่?`)) {
        return;
      }
    }
    const nextList = departmentsList.filter(d => d.id !== deptId);
    updateDepartments(nextList);
    addAuditLog('Delete Department', `Removed department: ${deptName} (${deptId})`);
    triggerNotification('ตัดรายการแผนกสำเร็จ', `ตัดแผนก "${deptName}" ออกจากระบบแล้ว`, 'info');
  };

  // Filtered Machines
  const filteredMachines = useMemo(() => {
    return machines.filter(m => {
      const catName = getCategoryName(m.typeId);
      const deptName = getDepartmentName(m.departmentId);
      
      const matchSearch = 
        m.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        m.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        catName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        deptName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (m.location && m.location.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (m.brand && m.brand.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (m.model && m.model.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (m.currentCustomer && m.currentCustomer.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (m.currentSite && m.currentSite.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchDept = selectedDept ? m.departmentId === selectedDept : true;
      const matchCat = selectedCategory ? m.typeId === selectedCategory : true;
      const matchStatus = selectedStatus ? m.status === selectedStatus : true;
      
      const matchLease = 
        selectedLeaseFilter === 'leased' ? m.isLeased === true :
        selectedLeaseFilter === 'owned' ? m.isLeased !== true : true;

      return matchSearch && matchDept && matchCat && matchStatus && matchLease;
    });
  }, [machines, searchTerm, selectedDept, selectedCategory, selectedStatus, selectedLeaseFilter]);

  // Open Create Modal
  const handleOpenAdd = () => {
    setEditingMachine(null);
    setMachineId('');
    setName('');
    setTypeId(categoriesList[0]?.id || 'MT-01');
    setDepartmentId(departmentsList[0]?.id || 'DEP-01');
    setIsCustomCategory(false);
    setCustomCategoryName('');
    setIsCustomDept(false);
    setCustomDeptName('');
    setLocation('');
    setBrand('');
    setModel('');
    setStartDate(new Date().toISOString().split('T')[0]);
    setImageUrl('https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=500&auto=format&fit=crop&q=60');
    setImagePreview('https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=500&auto=format&fit=crop&q=60');
    setStatus('Operational');
    setIsLeased(false);
    setCurrentCustomer('');
    setCurrentSite('');
    setRentalHistory([]);
    setUploadError('');
    setShowModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (m: Machine, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingMachine(m);
    setMachineId(m.id);
    setName(m.name);
    setTypeId(m.typeId || categoriesList[0]?.id || 'MT-01');
    setDepartmentId(m.departmentId || departmentsList[0]?.id || 'DEP-01');
    setIsCustomCategory(false);
    setCustomCategoryName('');
    setIsCustomDept(false);
    setCustomDeptName('');
    setLocation(m.location || '');
    setBrand(m.brand || '');
    setModel(m.model || '');
    setStartDate(m.startDate || new Date().toISOString().split('T')[0]);
    setImageUrl(m.imageUrl || '');
    setImagePreview(m.imageUrl || '');
    setStatus(m.status || 'Operational');
    setIsLeased(!!m.isLeased || !!m.currentCustomer);
    setCurrentCustomer(m.currentCustomer || '');
    setCurrentSite(m.currentSite || '');
    setRentalHistory(m.rentalHistory || []);
    setUploadError('');
    setShowModal(true);
  };

  // Open Delete Modal
  const handleOpenDelete = (m: Machine, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (currentUserRole !== 'Admin' && currentUserRole !== 'Supervisor') {
      alert('เฉพาะผู้ดูแลระบบ (Admin) หรือ หัวหน้างาน (Supervisor) เท่านั้นที่ได้รับสิทธิ์ลบหรือปลดระวางเครื่องจักร!');
      return;
    }
    setDeletingMachine(m);
  };

  // Execute Hard Delete
  const handleConfirmHardDelete = () => {
    if (!deletingMachine) return;
    const target = deletingMachine;
    setMachines(prev => prev.filter(m => m.id !== target.id));
    addAuditLog('Delete Machine', `Permanently deleted machine: ${target.name} (${target.id})`);
    triggerNotification('ลบเครื่องจักรสำเร็จ', `ลบข้อมูลเครื่องจักร ${target.id} ออกจากระบบเรียบร้อยแล้ว`, 'danger');
    setDeletingMachine(null);
  };

  // Execute Soft Delete (Decommission)
  const handleConfirmDecommission = () => {
    if (!deletingMachine) return;
    const target = deletingMachine;
    setMachines(prev => prev.map(m => m.id === target.id ? {
      ...m,
      status: 'Decommissioned',
      isActive: false
    } : m));
    addAuditLog('Decommission Machine', `Decommissioned machine: ${target.name} (${target.id})`);
    triggerNotification('ปลดระวางสำเร็จ', `ปรับสถานะเครื่องจักร ${target.id} เป็นปลดระวางเรียบร้อย`, 'warning');
    setDeletingMachine(null);
  };

  // Handle Image File Upload
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('กรุณาเลือกไฟล์รูปภาพเท่านั้น (JPG, PNG, WEBP)');
      return;
    }

    try {
      setIsUploading(true);
      setUploadError('');
      const dataUrl = await uploadMachineImage(file);
      setImageUrl(dataUrl);
      setImagePreview(dataUrl);
      triggerNotification('อัปโหลดรูปภาพสำเร็จ', `โหลดภาพ ${file.name} เรียบร้อยแล้ว`, 'success');
    } catch (err: any) {
      console.error('Image upload error:', err);
      setUploadError(err.message || 'ไม่สามารถอัปโหลดไฟล์รูปภาพได้');
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveImage = () => {
    setImageUrl('');
    setImagePreview('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Save Machine (Add or Edit)
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    if (currentUserRole !== 'Admin' && currentUserRole !== 'Supervisor') {
      alert('เฉพาะบทบาท Admin หรือ Supervisor เท่านั้นที่ได้รับอนุญาตให้จัดการทะเบียนเครื่องจักร!');
      return;
    }

    const trimmedId = machineId.trim().toUpperCase();
    const trimmedName = name.trim();

    // 1. Mandatory Validation Checks
    if (!trimmedId) {
      alert('กรุณาระบุรหัสเครื่องจักร (Machine ID)!');
      return;
    }

    if (!trimmedName) {
      alert('กรุณาระบุชื่อเครื่องจักร!');
      return;
    }

    let finalTypeId = typeId;
    let finalCategoryName = '';
    if (isCustomCategory) {
      if (!customCategoryName.trim()) {
        alert('กรุณากรอกชื่อหมวดหมู่ที่ต้องการกำหนดเอง!');
        return;
      }
      const existing = categoriesList.find(c => c.name.toLowerCase() === customCategoryName.trim().toLowerCase());
      if (existing) {
        finalTypeId = existing.id;
        finalCategoryName = existing.name;
      } else {
        const newCode = `MT-${Date.now().toString(36).substring(3, 7).toUpperCase()}`;
        const newCat: MachineType = {
          id: newCode,
          name: customCategoryName.trim(),
          code: newCode
        };
        updateCategories([...categoriesList, newCat]);
        finalTypeId = newCode;
        finalCategoryName = newCat.name;
      }
    } else {
      finalCategoryName = getCategoryName(finalTypeId);
    }

    let finalDeptId = departmentId;
    let finalDeptName = '';
    if (isCustomDept) {
      if (!customDeptName.trim()) {
        alert('กรุณากรอกชื่อแผนกที่ต้องการกำหนดเอง!');
        return;
      }
      const existing = departmentsList.find(d => d.name.toLowerCase() === customDeptName.trim().toLowerCase());
      if (existing) {
        finalDeptId = existing.id;
        finalDeptName = existing.name;
      } else {
        const newCode = `DEP-${Date.now().toString(36).substring(3, 7).toUpperCase()}`;
        const newDept: Department = {
          id: newCode,
          name: customDeptName.trim(),
          code: newCode
        };
        updateDepartments([...departmentsList, newDept]);
        finalDeptId = newCode;
        finalDeptName = newDept.name;
      }
    } else {
      finalDeptName = getDepartmentName(finalDeptId);
    }

    if (!finalTypeId) {
      alert('กรุณาเลือกหรือระบุกลุ่มหมวดหมู่เครื่องจักร!');
      return;
    }

    if (!finalDeptId) {
      alert('กรุณาเลือกหรือระบุแผนกเจ้าของดูแล!');
      return;
    }

    if (!startDate) {
      alert('กรุณาระบุวันที่เริ่มต้นรับความพร้อม (Ready Date)!');
      return;
    }

    // 2. Machine ID Uniqueness Check
    if (!editingMachine) {
      if (!isMachineIdUnique(machines, trimmedId)) {
        alert(`Machine ID "${trimmedId}" นี้มีอยู่ในระบบแล้ว กรุณาระบุ Machine ID ใหม่!`);
        return;
      }
    }

    // 3. Leasing Options Validation
    if (isLeased) {
      if (!currentCustomer.trim()) {
        alert('กรุณาระบุชื่อลูกค้าปัจจุบันที่เช่า (Customer Name) สำหรับเครื่องจักรเช่า!');
        return;
      }
      if (!currentSite.trim()) {
        alert('กรุณาระบุสถานที่ใช้งานติดตั้ง (Site Location) สำหรับเครื่องจักรเช่า!');
        return;
      }
    }

    const resolvedCategoryName = finalCategoryName || getCategoryName(finalTypeId);
    const resolvedDepartmentName = finalDeptName || getDepartmentName(finalDeptId);

    if (editingMachine) {
      // Edit existing machine
      setMachines(prev => prev.map(m => m.id === editingMachine.id ? {
        ...m,
        id: trimmedId,
        name: trimmedName,
        typeId: finalTypeId,
        categoryName: resolvedCategoryName,
        departmentId: finalDeptId,
        departmentName: resolvedDepartmentName,
        location: location.trim(),
        brand: brand.trim(),
        model: model.trim(),
        startDate,
        imageUrl: imageUrl || 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=500',
        status,
        isActive: status !== 'Decommissioned',
        isLeased,
        currentCustomer: isLeased ? currentCustomer.trim() : undefined,
        currentSite: isLeased ? currentSite.trim() : undefined,
        rentalHistory: rentalHistory.length > 0 ? rentalHistory : undefined
      } : m));

      addAuditLog('Edit Machine', `Updated Machine Master: ${trimmedName} (${trimmedId})`);
      triggerNotification('บันทึกสำเร็จ', `อัปเดตข้อมูลเครื่องจักร ${trimmedId} ลงฐานข้อมูลจริงแล้ว`, 'success');
    } else {
      // Register new machine
      const newMachine: Machine = {
        id: trimmedId,
        name: trimmedName,
        typeId: finalTypeId,
        categoryName: resolvedCategoryName,
        departmentId: finalDeptId,
        departmentName: resolvedDepartmentName,
        location: location.trim(),
        brand: brand.trim(),
        model: model.trim(),
        startDate,
        imageUrl: imageUrl || 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=500',
        status,
        isActive: status !== 'Decommissioned',
        isLeased,
        currentCustomer: isLeased ? currentCustomer.trim() : undefined,
        currentSite: isLeased ? currentSite.trim() : undefined,
        rentalHistory: rentalHistory.length > 0 ? rentalHistory : undefined
      };

      setMachines(prev => [newMachine, ...prev]);
      addAuditLog('Register Machine', `Created Machine Master: ${trimmedName} (${trimmedId})`);
      triggerNotification('ลงทะเบียนสำเร็จ', `เพิ่มเครื่องจักร ${trimmedId} เข้าสู่ Master Data สำเร็จ`, 'success');
    }

    setShowModal(false);
  };

  // Export Machine Registry to CSV
  const handleExportExcel = () => {
    let csvContent = '\uFEFF';
    csvContent += 'Machine ID,ชื่อเครื่องจักร,หมวดหมู่,แผนกเจ้าของดูแล,สถานที่ติดตั้ง,ยี่ห้อ,รุ่น,วันที่เริ่มต้นรับความพร้อม,สถานะ,เครื่องเช่า,ชื่อลูกค้าผู้เช่า,ไซต์งานติดตั้ง\n';
    
    filteredMachines.forEach(m => {
      csvContent += `"${m.id}","${m.name}","${getCategoryName(m.typeId)}","${getDepartmentName(m.departmentId)}","${m.location || '-'}","${m.brand || '-'}","${m.model || '-'}","${m.startDate}","${m.status}","${m.isLeased ? 'ใช่' : 'ไม่'}","${m.currentCustomer || '-'}","${m.currentSite || '-'}"\n`;
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `CMMS_Machines_Master_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerNotification('Export Master Data', 'ดาวน์โหลดข้อมูลทะเบียนเครื่องจักรสำเร็จ', 'success');
  };

  const getStatusBadge = (st: string) => {
    switch (st) {
      case 'Operational':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
            ทำงานปกติ (Ready)
          </span>
        );
      case 'Repairing':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
            <span className="h-2 w-2 rounded-full bg-amber-500"></span>
            อยู่ระหว่างซ่อม
          </span>
        );
      case 'Breakdown':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 border border-red-300 dark:border-red-800">
            <span className="h-2 w-2 rounded-full bg-red-600 animate-ping"></span>
            เครื่องชำรุด (Breakdown)
          </span>
        );
      case 'Decommissioned':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-100 text-gray-700 dark:bg-zinc-700 dark:text-zinc-300 border border-gray-300 dark:border-zinc-600">
            <span className="h-2 w-2 rounded-full bg-gray-400"></span>
            ปลดระวาง
          </span>
        );
    }
  };

  return (
    <div className="space-y-5" id="machines-master-portal">
      
      {/* Header & Controls */}
      <div className="bg-white dark:bg-zinc-800 p-4 rounded-xl shadow-xs border border-gray-200 dark:border-zinc-700 space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-xs">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-gray-900 dark:text-zinc-100">
                  ทะเบียนเครื่องจักร (Machinery Assets Master Data)
                </h2>
                <span className="bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-xs px-2.5 py-0.5 rounded-full font-mono font-bold border border-blue-200 dark:border-blue-800">
                  {machines.length} เครื่อง
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
                ฐานข้อมูลหลักเครื่องจักรทั้งหมดในระบบ ตารางแสดงผลพร้อม Action จัดการ แก้ไข และลบข้อมูล
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* View Mode Toggle: Table / Grid */}
            <div className="flex items-center bg-gray-100 dark:bg-zinc-700 p-1 rounded-lg border border-gray-200 dark:border-zinc-600">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-zinc-800 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-zinc-200'
                }`}
                title="มุมมองตาราง (Table View)"
              >
                <TableIcon className="h-4 w-4" />
                <span>ตาราง (Table)</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white dark:bg-zinc-800 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-zinc-200'
                }`}
                title="มุมมองการ์ด (Grid View)"
              >
                <LayoutGrid className="h-4 w-4" />
                <span>การ์ด (Grid)</span>
              </button>
            </div>

            <button
              onClick={handleExportExcel}
              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
              title="Export ข้อมูลเป็นไฟล์ CSV"
            >
              <Download className="h-4 w-4" />
              <span>Export CSV</span>
            </button>

            {(currentUserRole === 'Admin' || currentUserRole === 'Supervisor') && (
              <>
                <button
                  type="button"
                  onClick={() => setShowCatDeptModal('category')}
                  className="px-3 py-2 bg-gray-100 hover:bg-gray-200 dark:bg-zinc-700 dark:hover:bg-zinc-650 text-gray-700 dark:text-zinc-200 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border border-gray-300 dark:border-zinc-600 shadow-xs"
                  title="จัดการหมวดหมู่และแผนก (เพิ่ม/ตัดรายการออก)"
                >
                  <Settings2 className="h-4 w-4 text-blue-500" />
                  <span>จัดการหมวดหมู่/แผนก</span>
                </button>

                <button
                  onClick={handleOpenAdd}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <PlusCircle className="h-4 w-4" />
                  <span>เพิ่มเครื่องจักรใหม่</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5 pt-3 border-t border-gray-150 dark:border-zinc-700">
          <div className="relative">
            <input
              type="text"
              placeholder="ค้นหารหัส, ชื่อ, ลูกค้า, ยี่ห้อ..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs rounded-lg border border-gray-300 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-900 p-2.5 pl-8 text-gray-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-blue-500/30"
            />
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-3 text-gray-400" />
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="rounded-lg border border-gray-300 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-900 p-2.5 text-xs text-gray-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-blue-500/30 font-medium"
          >
            <option value="">หมวดหมู่ทั้งหมด ({categoriesList.length} ประเภท)</option>
            {categoriesList.map(cat => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>

          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="rounded-lg border border-gray-300 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-900 p-2.5 text-xs text-gray-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-blue-500/30 font-medium"
          >
            <option value="">แผนกทั้งหมด ({departmentsList.length} แผนก)</option>
            {departmentsList.map(dept => (
              <option key={dept.id} value={dept.id}>{dept.name}</option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="rounded-lg border border-gray-300 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-900 p-2.5 text-xs text-gray-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-blue-500/30 font-semibold"
          >
            <option value="">สถานะทั้งหมด</option>
            <option value="Operational">🟢 ทำงานปกติ (Operational)</option>
            <option value="Repairing">🟡 อยู่ระหว่างซ่อม (Repairing)</option>
            <option value="Breakdown">🔴 เครื่องชำรุด (Breakdown)</option>
            <option value="Decommissioned">⚪ ปลดระวาง (Decommissioned)</option>
          </select>

          <select
            value={selectedLeaseFilter}
            onChange={(e) => setSelectedLeaseFilter(e.target.value)}
            className="rounded-lg border border-gray-300 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-900 p-2.5 text-xs text-gray-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-blue-500/30 font-medium"
          >
            <option value="">สิทธิ์ถือครองทั้งหมด</option>
            <option value="leased">🏢 เครื่องปล่อยเช่า (Leasing)</option>
            <option value="owned">🏭 เครื่องของโรงงาน (Owned)</option>
          </select>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 1. TABLE VIEW (DEFAULT & HIGH EFFICIENCY)                     */}
      {/* ------------------------------------------------------------- */}
      {viewMode === 'table' && (
        <div className="bg-white dark:bg-zinc-800 rounded-xl shadow-xs border border-gray-200 dark:border-zinc-700 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-gray-50/80 dark:bg-zinc-850/80 border-b border-gray-200 dark:border-zinc-700 text-gray-600 dark:text-zinc-300 font-bold uppercase text-[10.5px] tracking-wider">
                  <th className="py-3 px-3.5 whitespace-nowrap">รหัสเครื่องจักร / รูปภาพ</th>
                  <th className="py-3 px-3.5 whitespace-nowrap min-w-[200px]">ชื่อเครื่องจักร & ยี่ห้อ/รุ่น</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">หมวดหมู่</th>
                  <th className="py-3 px-3.5 whitespace-nowrap min-w-[170px]">แผนก / สถานที่ติดตั้ง</th>
                  <th className="py-3 px-3.5 whitespace-nowrap min-w-[160px]">สิทธิ์ถือครอง / ลูกค้าเช่า</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">วันที่พร้อมใช้</th>
                  <th className="py-3 px-3.5 whitespace-nowrap text-center">สถานะ</th>
                  <th className="py-3 px-3.5 whitespace-nowrap text-center min-w-[150px] sticky right-0 bg-gray-50/95 dark:bg-zinc-850/95 shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.05)]">
                    ดำเนินการ (Action)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-150 dark:divide-zinc-750">
                {filteredMachines.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-gray-500 dark:text-zinc-400">
                      <div className="flex flex-col items-center justify-center space-y-2">
                        <AlertCircle className="h-8 w-8 text-gray-400" />
                        <p className="font-bold text-sm">ไม่พบเครื่องจักรที่ตรงกับเงื่อนไขการค้นหา</p>
                        <p className="text-xs text-gray-400">ลองล้างคำค้นหาหรือตัวกรองหมวดหมู่/แผนก</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredMachines.map((m, idx) => {
                    const categoryName = getCategoryName(m.typeId);
                    const departmentName = getDepartmentName(m.departmentId);

                    return (
                      <tr
                        key={m.id}
                        onClick={() => setViewDetailMachine(m)}
                        className="hover:bg-blue-50/40 dark:hover:bg-zinc-750/50 transition-colors cursor-pointer group"
                      >
                        {/* Machine ID & Thumbnail */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <div className="h-10 w-12 rounded-md overflow-hidden bg-gray-100 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 shrink-0">
                              <img
                                src={m.imageUrl || 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=200'}
                                alt={m.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              />
                            </div>
                            <div>
                              <span className="font-mono font-bold text-blue-600 dark:text-blue-400 block text-xs">
                                {m.id}
                              </span>
                              <span className="text-[10px] text-gray-400 dark:text-zinc-500">
                                #{idx + 1}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Name, Brand & Model */}
                        <td className="py-2.5 px-3.5">
                          <div className="font-bold text-gray-900 dark:text-zinc-100 line-clamp-1 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                            {m.name}
                          </div>
                          <div className="text-[11px] text-gray-500 dark:text-zinc-400 flex items-center gap-1.5 mt-0.5">
                            <Tag className="h-3 w-3 text-gray-400 shrink-0" />
                            <span>
                              {m.brand ? `${m.brand} ${m.model || ''}` : 'ไม่ระบุยี่ห้อ/รุ่น'}
                            </span>
                          </div>
                        </td>

                        {/* Category */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10.5px] font-semibold bg-gray-100 dark:bg-zinc-700 text-gray-800 dark:text-zinc-200 border border-gray-200 dark:border-zinc-600">
                            {categoryName}
                          </span>
                        </td>

                        {/* Department & Location */}
                        <td className="py-2.5 px-3.5">
                          <div className="font-semibold text-gray-800 dark:text-zinc-200 truncate">
                            {departmentName}
                          </div>
                          <div className="text-[11px] text-gray-500 dark:text-zinc-400 flex items-center gap-1 mt-0.5 truncate">
                            <MapPin className="h-3 w-3 text-gray-400 shrink-0" />
                            <span>{m.location || 'ไม่ได้ระบุสถานที่'}</span>
                          </div>
                        </td>

                        {/* Ownership / Leasing */}
                        <td className="py-2.5 px-3.5">
                          {m.isLeased || m.currentCustomer ? (
                            <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 rounded px-2 py-1 space-y-0.5 max-w-[200px]">
                              <span className="text-[10px] font-extrabold text-blue-700 dark:text-blue-300 uppercase flex items-center gap-1">
                                <Building2 className="h-3 w-3" /> เช่า: {m.currentCustomer}
                              </span>
                              {m.currentSite && (
                                <p className="text-[10px] text-gray-500 dark:text-zinc-400 truncate">
                                  📍 {m.currentSite}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-gray-500 dark:text-zinc-400">
                              <span>🏭</span> โรงงาน (Owned)
                            </span>
                          )}
                        </td>

                        {/* Ready Date */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap font-mono text-[11px] text-gray-600 dark:text-zinc-300">
                          {m.startDate || '-'}
                        </td>

                        {/* Status */}
                        <td className="py-2.5 px-3.5 whitespace-nowrap text-center">
                          {getStatusBadge(m.status)}
                        </td>

                        {/* ACTION COLUMN */}
                        <td 
                          className="py-2.5 px-3.5 whitespace-nowrap text-center sticky right-0 bg-white/95 dark:bg-zinc-800/95 group-hover:bg-blue-50/95 dark:group-hover:bg-zinc-750/95 transition-colors shadow-[-4px_0_6px_-2px_rgba(0,0,0,0.05)]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-center gap-1.5">
                            {/* View Detail Button */}
                            <button
                              type="button"
                              onClick={() => setViewDetailMachine(m)}
                              className="p-1.5 text-gray-600 hover:text-blue-600 dark:text-zinc-400 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-md transition cursor-pointer"
                              title="ดูรายละเอียดสเป็คเครื่องจักร"
                            >
                              <Eye className="h-4 w-4" />
                            </button>

                            {/* Edit Button */}
                            {(currentUserRole === 'Admin' || currentUserRole === 'Supervisor') && (
                              <button
                                type="button"
                                onClick={(e) => handleOpenEdit(m, e)}
                                className="px-2 py-1 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-900/60 text-blue-600 dark:text-blue-300 rounded-md font-bold text-[11px] flex items-center gap-1 transition cursor-pointer border border-blue-200 dark:border-blue-800"
                                title="แก้ไขข้อมูลเครื่องจักร"
                              >
                                <Edit className="h-3.5 w-3.5" />
                                <span>แก้ไข</span>
                              </button>
                            )}

                            {/* Delete / Decommission Button */}
                            {(currentUserRole === 'Admin' || currentUserRole === 'Supervisor') && (
                              <button
                                type="button"
                                onClick={(e) => handleOpenDelete(m, e)}
                                className="px-2 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/50 dark:hover:bg-red-900/60 text-red-600 dark:text-red-300 rounded-md font-bold text-[11px] flex items-center gap-1 transition cursor-pointer border border-red-200 dark:border-red-800"
                                title="ลบหรือปลดระวางเครื่องจักร"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>ลบ</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Table Footer Count */}
          <div className="p-3 bg-gray-50/80 dark:bg-zinc-850/80 border-t border-gray-200 dark:border-zinc-700 flex flex-wrap items-center justify-between text-xs text-gray-500 dark:text-zinc-400 gap-2">
            <span>
              แสดงข้อมูลเครื่องจักร <b>{filteredMachines.length}</b> จากทั้งหมด <b>{machines.length}</b> รายการ
            </span>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500"></span> ปกติ: {machines.filter(m => m.status === 'Operational').length}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500"></span> ซ่อม: {machines.filter(m => m.status === 'Repairing').length}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-red-500"></span> ชำรุด: {machines.filter(m => m.status === 'Breakdown').length}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-gray-400"></span> ปลดระวาง: {machines.filter(m => m.status === 'Decommissioned').length}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 2. GRID CARDS VIEW (ALTERNATIVE VISUAL MODE)                 */}
      {/* ------------------------------------------------------------- */}
      {viewMode === 'grid' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredMachines.length === 0 ? (
            <div className="col-span-full bg-white dark:bg-zinc-800 p-12 text-center rounded-xl border border-gray-200 dark:border-zinc-700 space-y-3">
              <AlertCircle className="h-10 w-10 text-gray-400 mx-auto" />
              <p className="text-gray-500 dark:text-zinc-400 font-bold text-sm">ไม่พบเครื่องจักรที่ตรงกับเงื่อนไขการค้นหา</p>
              {(currentUserRole === 'Admin' || currentUserRole === 'Supervisor') && (
                <button
                  onClick={handleOpenAdd}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <PlusCircle className="h-4 w-4" /> เพิ่มเครื่องจักรใหม่เข้าระบบ
                </button>
              )}
            </div>
          ) : (
            filteredMachines.map(m => {
              const categoryName = getCategoryName(m.typeId);
              const departmentName = getDepartmentName(m.departmentId);

              return (
                <div
                  key={m.id}
                  onClick={() => setViewDetailMachine(m)}
                  className="group cursor-pointer bg-white dark:bg-zinc-800 hover:shadow-xl transition-all rounded-xl overflow-hidden border border-gray-200 dark:border-zinc-700 flex flex-col justify-between"
                >
                  {/* Machine Photo Header */}
                  <div className="h-44 relative bg-gray-100 dark:bg-zinc-900 overflow-hidden">
                    <img
                      src={m.imageUrl || 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=500'}
                      alt={m.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />

                    {/* Status Badge */}
                    <div className="absolute top-3 right-3">
                      {getStatusBadge(m.status)}
                    </div>

                    {/* Category Pill Tag */}
                    <div className="absolute top-3 left-3">
                      <span className="bg-zinc-900/85 backdrop-blur-xs text-white text-[10px] px-2 py-0.5 rounded font-semibold border border-white/20">
                        {categoryName}
                      </span>
                    </div>

                    {/* Bottom Gradient overlay with ID and Name */}
                    <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-3">
                      <span className="font-mono text-[11px] font-bold text-blue-400 block tracking-wider">{m.id}</span>
                      <h4 className="text-white font-bold text-sm truncate">{m.name}</h4>
                    </div>
                  </div>

                  {/* Card Body - Specifications and Department */}
                  <div className="p-4 space-y-3 text-xs text-gray-600 dark:text-zinc-300 flex-1">
                    
                    {/* Department & Location */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-gray-400 block text-[10px] flex items-center gap-1">
                          <Building2 className="h-3 w-3" /> แผนกเจ้าของดูแล:
                        </span>
                        <span className="font-bold text-gray-800 dark:text-zinc-200 block truncate">{departmentName}</span>
                      </div>

                      <div>
                        <span className="text-gray-400 block text-[10px] flex items-center gap-1">
                          <MapPin className="h-3 w-3" /> สถานที่ติดตั้ง:
                        </span>
                        <span className="font-semibold block truncate">{m.location || 'ไม่ได้ระบุ'}</span>
                      </div>
                    </div>

                    {/* Ready Date & Brand / Model */}
                    <div className="grid grid-cols-2 gap-2 border-t pt-2 border-gray-100 dark:border-zinc-700/60 font-mono text-[11px]">
                      <div>
                        <span className="text-gray-400 block font-sans text-[10px] flex items-center gap-1">
                          <Calendar className="h-3 w-3" /> รับความพร้อม (Ready):
                        </span>
                        <span className="font-semibold text-gray-700 dark:text-zinc-300 block truncate">{m.startDate}</span>
                      </div>

                      <div>
                        <span className="text-gray-400 block font-sans text-[10px] flex items-center gap-1">
                          <Tag className="h-3 w-3" /> ยี่ห้อ/รุ่น:
                        </span>
                        <span className="font-semibold text-gray-700 dark:text-zinc-300 block truncate">
                          {m.brand ? `${m.brand} ${m.model || ''}` : '-'}
                        </span>
                      </div>
                    </div>

                    {/* Leasing Option Section */}
                    <div className="border-t pt-2 border-gray-100 dark:border-zinc-700/60">
                      {m.isLeased || m.currentCustomer ? (
                        <div className="bg-blue-50/70 dark:bg-blue-950/30 p-2.5 rounded-md border border-blue-200 dark:border-blue-900/50 space-y-0.5">
                          <span className="text-blue-700 dark:text-blue-400 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1">
                            <Building2 className="h-3 w-3" /> เครื่องปล่อยเช่า (Leased)
                          </span>
                          <div className="font-bold text-gray-900 dark:text-zinc-100 truncate">{m.currentCustomer}</div>
                          <div className="text-gray-600 dark:text-zinc-400 text-[10.5px] truncate">
                            📍 ไซต์งาน: {m.currentSite || 'ไม่ระบุไซต์งาน'}
                          </div>
                        </div>
                      ) : (
                        <div className="bg-gray-50 dark:bg-zinc-900/40 p-2 rounded border border-gray-150 dark:border-zinc-800 text-center text-gray-400 dark:text-zinc-500 italic text-[10.5px]">
                          🏭 ใช้งานภายในโรงงาน (Owned Equipment)
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="p-3 border-t border-gray-100 dark:border-zinc-700/70 bg-gray-50/70 dark:bg-zinc-850/50 flex justify-between items-center">
                    <span className="text-[10px] text-gray-400 flex items-center gap-1">
                      <Eye className="h-3.5 w-3.5 text-blue-500" /> คลิกเพื่อดูสเป็คเต็ม
                    </span>

                    {(currentUserRole === 'Admin' || currentUserRole === 'Supervisor') && (
                      <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={(e) => handleOpenEdit(m, e)}
                          className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-600 dark:text-blue-400 rounded text-xs font-bold transition cursor-pointer flex items-center gap-1"
                        >
                          <Edit className="h-3.5 w-3.5" /> แก้ไข
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleOpenDelete(m, e)}
                          className="px-2.5 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 rounded text-xs font-bold transition cursor-pointer flex items-center gap-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> ลบ
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 3. DELETE / DECOMMISSION CONFIRMATION MODAL                   */}
      {/* ------------------------------------------------------------- */}
      {deletingMachine && (
        <div className="fixed inset-0 bg-black/65 flex items-center justify-center p-4 z-50 animate-fade-in font-sans">
          <div className="bg-white dark:bg-zinc-850 rounded-2xl shadow-2xl max-w-md w-full border border-gray-200 dark:border-zinc-700 overflow-hidden">
            <div className="p-5 text-center space-y-3">
              <div className="h-12 w-12 rounded-full bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
                <AlertTriangle className="h-6 w-6" />
              </div>

              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-zinc-100">
                  ยืนยันการจัดการเครื่องจักร
                </h3>
                <p className="text-xs text-gray-500 dark:text-zinc-400 mt-1">
                  เครื่องจักร: <b className="text-gray-900 dark:text-zinc-200">{deletingMachine.name}</b> ({deletingMachine.id})
                </p>
              </div>

              <p className="text-xs text-gray-600 dark:text-zinc-300 text-left bg-gray-50 dark:bg-zinc-900 p-3 rounded-lg border border-gray-200 dark:border-zinc-700 leading-relaxed">
                กรุณาเลือกรูปแบบการดำเนินการที่ต้องการ:
                <br />• <b>ปลดระวาง (แนะนำ):</b> คงประวัติงานซ่อมและใบสั่งงานไว้ แต่ปิดการใช้งานเครื่อง
                <br />• <b>ลบข้อมูลถาวร:</b> ลบเครื่องจักรออกจากฐานข้อมูล
              </p>
            </div>

            <div className="p-4 bg-gray-50 dark:bg-zinc-900/70 border-t border-gray-200 dark:border-zinc-700 flex flex-col sm:flex-row justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingMachine(null)}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 dark:bg-zinc-700 dark:hover:bg-zinc-600 rounded-lg text-xs font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              
              <button
                type="button"
                onClick={handleConfirmDecommission}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
              >
                <span>⚪ ปลดระวาง (Decommission)</span>
              </button>

              {currentUserRole === 'Admin' && (
                <button
                  type="button"
                  onClick={handleConfirmHardDelete}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>ลบถาวร</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 4. MACHINE CREATE / EDIT MODAL FORM                           */}
      {/* ------------------------------------------------------------- */}
      {showModal && (
        <div className="fixed inset-0 bg-black/65 flex items-center justify-center p-4 z-50 animate-fade-in font-sans">
          <div className="bg-white dark:bg-zinc-800 rounded-xl shadow-2xl max-w-xl w-full border border-gray-200 dark:border-zinc-700 max-h-[90vh] flex flex-col overflow-hidden">
            
            {/* Modal Header */}
            <div className="p-4 border-b border-gray-200 dark:border-zinc-700 flex justify-between items-center bg-gray-50 dark:bg-zinc-850 flex-shrink-0">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-blue-600 text-white rounded-md">
                  <PlusCircle className="h-4 w-4" />
                </div>
                <h4 className="font-bold text-gray-900 dark:text-zinc-100 text-sm">
                  {editingMachine ? `แก้ไขสเป็คเครื่องจักร: ${editingMachine.id}` : 'ลงทะเบียนเครื่องจักรใหม่ (Machine Master)'}
                </h4>
              </div>
              <button 
                onClick={() => setShowModal(false)} 
                className="text-gray-400 hover:text-gray-700 dark:hover:text-white font-bold text-xl cursor-pointer p-1"
              >
                ×
              </button>
            </div>

            {/* Modal Form Content */}
            <form onSubmit={handleSave} className="p-5 space-y-4 text-xs text-gray-700 dark:text-zinc-300 flex-1 overflow-y-auto">
              
              {/* SECTION 1: ข้อมูลพื้นฐานเครื่องจักร */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 pb-1 border-b border-gray-150 dark:border-zinc-700 font-bold text-gray-800 dark:text-zinc-200">
                  <Tag className="h-3.5 w-3.5 text-blue-500" />
                  <span>1. ข้อมูลพื้นฐานเครื่องจักร (General Master Info)</span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block font-bold">
                      รหัสเครื่องจักร <span className="text-red-500">*</span> (Machine ID)
                    </label>
                    <input
                      type="text"
                      required
                      value={machineId}
                      onChange={(e) => setMachineId(e.target.value.toUpperCase().replace(/\s/g, ''))}
                      placeholder="เช่น MC-CUT-001"
                      className="w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-xs font-mono font-bold text-gray-900 dark:text-zinc-100 outline-none focus:ring-1 focus:ring-blue-500"
                      disabled={!!editingMachine}
                    />
                    {!editingMachine && (
                      <span className="text-[10px] text-gray-400">ต้องไม่ซ้ำกับ Machine ID เดิมในระบบ</span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="block font-bold">
                      ชื่อเครื่องจักรจริง <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="เช่น เครื่องตัดและซอยแผ่นความเร็วสูง"
                      className="w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-xs text-gray-900 dark:text-zinc-100 outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <label className="block font-bold text-gray-800 dark:text-zinc-200">
                        กลุ่มหมวดหมู่เครื่องจักร <span className="text-red-500">*</span>
                      </label>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setIsCustomCategory(!isCustomCategory)}
                          className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer font-bold flex items-center gap-0.5"
                        >
                          {isCustomCategory ? 'เลือกจากรายการ' : '➕ ระบุเอง'}
                        </button>
                        <span className="text-gray-300 dark:text-zinc-600">|</span>
                        <button
                          type="button"
                          onClick={() => setShowCatDeptModal('category')}
                          className="text-gray-500 dark:text-zinc-400 hover:text-blue-600 cursor-pointer font-bold flex items-center gap-0.5"
                          title="จัดการ/ตัดหมวดหมู่ออก"
                        >
                          <Settings2 className="h-3 w-3" /> จัดการ
                        </button>
                      </div>
                    </div>

                    {isCustomCategory ? (
                      <div className="space-y-1">
                        <input
                          type="text"
                          required
                          placeholder="พิมพ์ชื่อหมวดหมู่ใหม่ เช่น เครื่องพ่นเลเซอร์..."
                          value={customCategoryName}
                          onChange={(e) => setCustomCategoryName(e.target.value)}
                          className="w-full rounded-md border border-blue-400 dark:border-blue-500 bg-blue-50/40 dark:bg-blue-950/20 p-2 font-medium text-gray-900 dark:text-zinc-100 outline-none focus:ring-1 focus:ring-blue-500"
                        />
                        <span className="text-[10.5px] text-blue-600 dark:text-blue-400 block font-medium">
                          ✨ ระบบจะสร้างหมวดหมู่นี้ลงใน Master Data ให้อัตโนมัติเมื่อกดบันทึก
                        </span>
                      </div>
                    ) : (
                      <select
                        value={typeId}
                        onChange={(e) => {
                          if (e.target.value === '__CUSTOM__') {
                            setIsCustomCategory(true);
                          } else {
                            setTypeId(e.target.value);
                          }
                        }}
                        className="w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 font-semibold text-gray-900 dark:text-zinc-100 outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        {categoriesList.map(cat => (
                          <option key={cat.id} value={cat.id}>{cat.name}</option>
                        ))}
                        <option value="__CUSTOM__">➕ ระบุหมวดหมู่ใหม่ / พิมพ์เอง...</option>
                      </select>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <label className="block font-bold text-gray-800 dark:text-zinc-200">
                        แผนกเจ้าของดูแล <span className="text-red-500">*</span>
                      </label>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setIsCustomDept(!isCustomDept)}
                          className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer font-bold flex items-center gap-0.5"
                        >
                          {isCustomDept ? 'เลือกจากรายการ' : '➕ ระบุเอง'}
                        </button>
                        <span className="text-gray-300 dark:text-zinc-600">|</span>
                        <button
                          type="button"
                          onClick={() => setShowCatDeptModal('department')}
                          className="text-gray-500 dark:text-zinc-400 hover:text-blue-600 cursor-pointer font-bold flex items-center gap-0.5"
                          title="จัดการ/ตัดแผนกออก"
                        >
                          <Settings2 className="h-3 w-3" /> จัดการ
                        </button>
                      </div>
                    </div>

                    {isCustomDept ? (
                      <div className="space-y-1">
                        <input
                          type="text"
                          required
                          placeholder="พิมพ์ชื่อแผนกใหม่ เช่น ฝ่ายห้องควบคุมอัตโนมัติ..."
                          value={customDeptName}
                          onChange={(e) => setCustomDeptName(e.target.value)}
                          className="w-full rounded-md border border-blue-400 dark:border-blue-500 bg-blue-50/40 dark:bg-blue-950/20 p-2 font-medium text-gray-900 dark:text-zinc-100 outline-none focus:ring-1 focus:ring-blue-500"
                        />
                        <span className="text-[10.5px] text-blue-600 dark:text-blue-400 block font-medium">
                          ✨ ระบบจะสร้างแผนกนี้ลงใน Master Data ให้อัตโนมัติเมื่อกดบันทึก
                        </span>
                      </div>
                    ) : (
                      <select
                        value={departmentId}
                        onChange={(e) => {
                          if (e.target.value === '__CUSTOM__') {
                            setIsCustomDept(true);
                          } else {
                            setDepartmentId(e.target.value);
                          }
                        }}
                        className="w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 font-semibold text-gray-900 dark:text-zinc-100 outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        {departmentsList.map(dept => (
                          <option key={dept.id} value={dept.id}>{dept.name}</option>
                        ))}
                        <option value="__CUSTOM__">➕ ระบุแผนกใหม่ / พิมพ์เอง...</option>
                      </select>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block font-bold">สถานที่ติดตั้งจริง / โซนไซต์งาน</label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="เช่น อาคาร 2 ชั้น 1 ฝั่งตะวันออก"
                      className="w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-xs text-gray-900 dark:text-zinc-100 outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block font-bold">
                      วันที่เริ่มต้นรับความพร้อม <span className="text-red-500">*</span> (Ready Date)
                    </label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-xs font-mono text-gray-900 dark:text-zinc-100 outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block font-bold">ยี่ห้อ (Brand)</label>
                    <input
                      type="text"
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      placeholder="Mazak / Siemens / FANUC"
                      className="w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-xs text-gray-900 dark:text-zinc-100 outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block font-bold">รุ่น (Model)</label>
                    <input
                      type="text"
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      placeholder="Quick Turn 250 / V-Core"
                      className="w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-xs text-gray-900 dark:text-zinc-100 outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 2: รูปภาพเครื่องจักร (Upload Image) */}
              <div className="space-y-2.5 border-t pt-3 border-gray-150 dark:border-zinc-700">
                <div className="flex items-center gap-1.5 font-bold text-gray-800 dark:text-zinc-200">
                  <ImageIcon className="h-3.5 w-3.5 text-blue-500" />
                  <span>2. รูปภาพเครื่องจักร (Machine Image Upload)</span>
                </div>

                <div className="p-3 border border-dashed border-gray-300 dark:border-zinc-700 rounded-lg bg-gray-50/50 dark:bg-zinc-900/30 space-y-3">
                  {imagePreview ? (
                    <div className="flex items-center gap-3">
                      <div className="h-20 w-28 rounded-md overflow-hidden bg-zinc-900 border border-gray-200 dark:border-zinc-700 flex-shrink-0">
                        <img
                          src={imagePreview}
                          alt="Preview"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="space-y-1.5 flex-1">
                        <span className="text-green-600 dark:text-green-400 font-bold flex items-center gap-1 text-[11px]">
                          <CheckCircle2 className="h-3.5 w-3.5" /> พร้อมใช้งานในระบบ
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-2.5 py-1 bg-gray-200 hover:bg-gray-300 dark:bg-zinc-700 dark:hover:bg-zinc-650 rounded text-[11px] font-bold cursor-pointer"
                          >
                            เปลี่ยนรูปภาพ
                          </button>
                          <button
                            type="button"
                            onClick={handleRemoveImage}
                            className="px-2.5 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 text-red-600 rounded text-[11px] font-bold cursor-pointer"
                          >
                            ลบรูปภาพ
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div 
                      onClick={() => fileInputRef.current?.click()}
                      className="p-4 text-center cursor-pointer hover:bg-blue-50/50 dark:hover:bg-blue-950/20 rounded-md transition"
                    >
                      <Upload className="h-6 w-6 text-blue-500 mx-auto mb-1" />
                      <p className="font-bold text-gray-700 dark:text-zinc-300">คลิกเพื่อเลือกไฟล์รูปภาพจากเครื่องคอมพิวเตอร์</p>
                      <p className="text-[10px] text-gray-400">รองรับไฟล์ JPG, PNG, WEBP (ขนาดไม่เกิน 5MB)</p>
                    </div>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png, image/jpeg, image/jpg, image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  {uploadError && (
                    <p className="text-red-500 font-bold text-[10px] flex items-center gap-1">
                      <AlertCircle className="h-3 w-3" /> {uploadError}
                    </p>
                  )}
                </div>
              </div>

              {/* SECTION 3: สถานะเครื่องจักร */}
              <div className="space-y-2 border-t pt-3 border-gray-150 dark:border-zinc-700">
                <label className="block font-bold">3. สถานะขีดความพร้อมปัจจุบัน (Machine Status)</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 font-bold text-gray-900 dark:text-zinc-100 outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="Operational">🟢 ทำงานปกติ (Operational - พร้อมรันการผลิต)</option>
                  <option value="Repairing">🟡 อยู่ระหว่างซ่อมบำรุง (Repairing)</option>
                  <option value="Breakdown">🔴 เครื่องขัดข้องชำรุด (Breakdown)</option>
                  <option value="Decommissioned">⚪ ปลดระวาง (Decommissioned)</option>
                </select>
              </div>

              {/* SECTION 4: รายละเอียดการปล่อยเช่า (LEASING OPTION) */}
              <div className="p-3.5 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40 rounded-lg space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <span className="font-bold text-gray-900 dark:text-zinc-100 text-xs">
                      4. รายละเอียดการปล่อยเช่า (LEASING OPTION)
                    </span>
                  </div>

                  <label className="flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isLeased}
                      onChange={(e) => setIsLeased(e.target.checked)}
                      className="h-4 w-4 text-blue-600 rounded cursor-pointer"
                    />
                    <span className="font-bold text-blue-700 dark:text-blue-300 text-xs">
                      เครื่องจักรนี้เป็นเครื่องเช่า
                    </span>
                  </label>
                </div>

                {isLeased && (
                  <div className="grid grid-cols-2 gap-3 pt-1 animate-fade-in">
                    <div className="space-y-1">
                      <label className="block font-bold text-gray-700 dark:text-zinc-300">
                        ชื่อลูกค้าปัจจุบันที่เช่า <span className="text-red-500">*</span> (Customer Name)
                      </label>
                      <input
                        type="text"
                        required={isLeased}
                        value={currentCustomer}
                        onChange={(e) => setCurrentCustomer(e.target.value)}
                        placeholder="เช่น บริษัท สยามฟู้ดส์ จำกัด"
                        className="w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-xs text-gray-900 dark:text-zinc-100 outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block font-bold text-gray-700 dark:text-zinc-300">
                        ใช้งานติดตั้งที่ <span className="text-red-500">*</span> (Site Location)
                      </label>
                      <input
                        type="text"
                        required={isLeased}
                        value={currentSite}
                        onChange={(e) => setCurrentSite(e.target.value)}
                        placeholder="เช่น โรงงาน A นิคมอุตสาหกรรมบางปู"
                        className="w-full rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-xs text-gray-900 dark:text-zinc-100 outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Actions */}
              <div className="pt-3 border-t border-gray-200 dark:border-zinc-700 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 bg-gray-100 dark:bg-zinc-700 hover:bg-gray-200 dark:hover:bg-zinc-650 rounded-md font-bold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>บันทึกเครื่องจักร Master Data</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 5. MACHINE DETAILS SPECS MODAL                                */}
      {/* ------------------------------------------------------------- */}
      {viewDetailMachine && (
        <div className="fixed inset-0 bg-black/65 flex items-center justify-center p-4 z-50 animate-fade-in font-sans">
          <div className="bg-white dark:bg-zinc-800 rounded-xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-hidden border border-gray-200 dark:border-zinc-700 flex flex-col justify-between">
            
            {/* Detail Banner Header */}
            <div className="h-48 relative bg-gray-100 dark:bg-zinc-900 flex-shrink-0">
              <img
                src={viewDetailMachine.imageUrl || 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=500'}
                alt={viewDetailMachine.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent p-5 flex flex-col justify-between">
                <div className="flex justify-between items-start">
                  <span className="bg-blue-600 text-white text-[10px] px-2.5 py-0.5 rounded font-mono font-bold">
                    MASTER ASSET: {viewDetailMachine.id}
                  </span>
                  <button
                    onClick={() => setViewDetailMachine(null)}
                    className="text-white hover:text-red-400 font-bold text-2xl cursor-pointer p-1"
                  >
                    ×
                  </button>
                </div>

                <div>
                  <span className="bg-white/20 backdrop-blur-xs text-white text-[10px] px-2 py-0.5 rounded font-semibold mb-1 inline-block">
                    {getCategoryName(viewDetailMachine.typeId)}
                  </span>
                  <h3 className="text-white font-bold text-base leading-tight font-sans">
                    {viewDetailMachine.name}
                  </h3>
                </div>
              </div>
            </div>

            {/* Detail Body */}
            <div className="p-5 text-xs text-gray-700 dark:text-zinc-300 space-y-4 flex-1 overflow-y-auto">
              <div className="grid grid-cols-2 gap-3 bg-gray-50 dark:bg-zinc-900/50 p-3.5 rounded-lg border border-gray-150 dark:border-zinc-700">
                <div>
                  <span className="text-gray-400 block text-[10.5px]">แผนกเจ้าของดูแล:</span>
                  <strong className="text-gray-900 dark:text-zinc-100 text-xs">
                    {getDepartmentName(viewDetailMachine.departmentId)}
                  </strong>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10.5px]">สถานที่ติดตั้ง:</span>
                  <strong className="text-gray-900 dark:text-zinc-100 text-xs">
                    {viewDetailMachine.location || 'ไม่ได้ระบุ'}
                  </strong>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10.5px]">วันที่เริ่มต้นรับความพร้อม:</span>
                  <strong className="text-gray-900 dark:text-zinc-100 font-mono text-xs">
                    {viewDetailMachine.startDate}
                  </strong>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10.5px]">สถานะความพร้อม:</span>
                  <div className="mt-1">
                    {getStatusBadge(viewDetailMachine.status)}
                  </div>
                </div>
              </div>

              {/* Brand & Model */}
              <div className="p-3 bg-gray-50 dark:bg-zinc-800 rounded-lg border border-gray-200 dark:border-zinc-700 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-gray-400 block text-[10px]">ยี่ห้อ (Brand):</span>
                  <strong className="text-gray-800 dark:text-zinc-100">{viewDetailMachine.brand || '-'}</strong>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px]">รุ่น (Model):</span>
                  <strong className="text-gray-800 dark:text-zinc-100">{viewDetailMachine.model || '-'}</strong>
                </div>
              </div>

              {/* Leasing Details */}
              <div className="space-y-2 border-t pt-3 border-gray-150 dark:border-zinc-700">
                <span className="text-gray-900 dark:text-zinc-100 font-bold block text-xs flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-blue-500" /> ข้อมูลสิทธิ์การถือครองและการเช่า (Leasing Option)
                </span>

                {viewDetailMachine.isLeased || viewDetailMachine.currentCustomer ? (
                  <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 space-y-1">
                    <span className="text-blue-700 dark:text-blue-300 font-bold text-[10px] bg-blue-100 dark:bg-blue-900/50 px-2 py-0.5 rounded">
                      🏢 กำลังปล่อยเช่า (Active Leased)
                    </span>
                    <div className="font-bold text-gray-900 dark:text-white text-xs pt-1">
                      ลูกค้า: {viewDetailMachine.currentCustomer}
                    </div>
                    <div className="text-gray-600 dark:text-zinc-300 text-[11px]">
                      📍 สถานที่ใช้งานติดตั้ง: {viewDetailMachine.currentSite || 'ไม่ได้ระบุ'}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg bg-gray-50 dark:bg-zinc-900/40 border border-gray-200 dark:border-zinc-800 text-center text-gray-400 dark:text-zinc-500 italic text-[11px]">
                    📦 ไม่มีสัญญาเช่า (ใช้งานหมุนเวียนภายในโรงงาน)
                  </div>
                )}
              </div>
            </div>

            {/* Detail Footer */}
            <div className="p-4 bg-gray-50 dark:bg-zinc-850 border-t border-gray-200 dark:border-zinc-700 flex justify-between items-center">
              <div className="flex gap-2">
                {(currentUserRole === 'Admin' || currentUserRole === 'Supervisor') && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const m = viewDetailMachine;
                        setViewDetailMachine(null);
                        handleOpenEdit(m);
                      }}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs"
                    >
                      <Edit className="h-3.5 w-3.5" /> แก้ไขเครื่องจักร
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const m = viewDetailMachine;
                        setViewDetailMachine(null);
                        handleOpenDelete(m);
                      }}
                      className="px-3 py-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-300 rounded-md text-xs font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> ลบ/ปลดระวาง
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setViewDetailMachine(null)}
                className="px-4 py-1.5 bg-gray-200 dark:bg-zinc-700 hover:bg-gray-300 dark:hover:bg-zinc-600 rounded-md text-xs font-bold cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CATEGORY & DEPARTMENT MANAGER MODAL */}
      {showCatDeptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-zinc-800 rounded-xl max-w-2xl w-full border border-gray-200 dark:border-zinc-700 shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 border-b border-gray-200 dark:border-zinc-700 flex justify-between items-center bg-gray-50 dark:bg-zinc-850">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-blue-600 text-white rounded-lg">
                  <Settings2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 dark:text-zinc-100 text-sm">
                    จัดการหมวดหมู่และแผนก (Master Categories & Departments)
                  </h3>
                  <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                    เพิ่มหมวดหมู่หรือแผนกใหม่ และตัดรายการที่ไม่ได้ใช้งานออกจากระบบ
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCatDeptModal(null)}
                className="text-gray-400 hover:text-gray-700 dark:hover:text-white p-1 rounded-md"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Tab Selector */}
            <div className="flex border-b border-gray-200 dark:border-zinc-700 bg-gray-100/70 dark:bg-zinc-900/50 p-1.5 gap-2">
              <button
                type="button"
                onClick={() => setShowCatDeptModal('category')}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                  showCatDeptModal === 'category'
                    ? 'bg-white dark:bg-zinc-800 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-zinc-200'
                }`}
              >
                <Tag className="h-3.5 w-3.5" />
                <span>หมวดหมู่เครื่องจักร ({categoriesList.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCatDeptModal('department')}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                  showCatDeptModal === 'department'
                    ? 'bg-white dark:bg-zinc-800 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-zinc-200'
                }`}
              >
                <Building2 className="h-3.5 w-3.5" />
                <span>แผนกเจ้าของดูแล ({departmentsList.length})</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
              {showCatDeptModal === 'category' && (
                <div className="space-y-4">
                  {/* Add New Category Card */}
                  <div className="p-3.5 bg-blue-50/60 dark:bg-blue-950/20 rounded-lg border border-blue-200 dark:border-blue-900/50 space-y-3">
                    <span className="font-bold text-blue-900 dark:text-blue-300 block text-xs flex items-center gap-1.5">
                      <Plus className="h-3.5 w-3.5" /> เพิ่มหมวดหมู่เครื่องจักรใหม่
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder="รหัส เช่น MT-12 (เว้นว่างเพื่อ auto)"
                        value={newCatCode}
                        onChange={(e) => setNewCatCode(e.target.value.toUpperCase())}
                        className="rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-xs text-gray-900 dark:text-zinc-100 font-mono"
                      />
                      <input
                        type="text"
                        placeholder="ชื่อหมวดหมู่ เช่น เครื่องพ่นเลเซอร์..."
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        className="sm:col-span-2 rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-xs text-gray-900 dark:text-zinc-100"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddCategory}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-bold text-xs cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <Plus className="h-3.5 w-3.5" /> บันทึกเพิ่มหมวดหมู่
                    </button>
                  </div>

                  {/* List & Delete Table */}
                  <div className="border border-gray-200 dark:border-zinc-700 rounded-lg overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-gray-100 dark:bg-zinc-900 text-gray-600 dark:text-zinc-400 text-[11px] uppercase border-b border-gray-200 dark:border-zinc-700">
                        <tr>
                          <th className="p-2.5 font-bold">รหัส</th>
                          <th className="p-2.5 font-bold">ชื่อหมวดหมู่</th>
                          <th className="p-2.5 font-bold text-center">เครื่องจักรที่ผูก</th>
                          <th className="p-2.5 font-bold text-right">ดำเนินการ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-150 dark:divide-zinc-700 text-xs">
                        {categoriesList.map(cat => {
                          const count = machines.filter(m => m.typeId === cat.id).length;
                          return (
                            <tr key={cat.id} className="hover:bg-gray-50 dark:hover:bg-zinc-750">
                              <td className="p-2.5 font-mono font-bold text-blue-600 dark:text-blue-400">
                                {cat.id}
                              </td>
                              <td className="p-2.5 font-medium text-gray-900 dark:text-zinc-100">
                                {cat.name}
                              </td>
                              <td className="p-2.5 text-center font-mono">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  count > 0 ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300' : 'bg-gray-100 dark:bg-zinc-700 text-gray-500'
                                }`}>
                                  {count} เครื่อง
                                </span>
                              </td>
                              <td className="p-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCategory(cat.id, cat.name)}
                                  className="px-2 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-300 rounded text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 border border-red-200 dark:border-red-900/50"
                                  title="ตัดรายการนี้ออก"
                                >
                                  <Trash2 className="h-3 w-3" /> ตัดรายการออก
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {showCatDeptModal === 'department' && (
                <div className="space-y-4">
                  {/* Add New Dept Card */}
                  <div className="p-3.5 bg-blue-50/60 dark:bg-blue-950/20 rounded-lg border border-blue-200 dark:border-blue-900/50 space-y-3">
                    <span className="font-bold text-blue-900 dark:text-blue-300 block text-xs flex items-center gap-1.5">
                      <Plus className="h-3.5 w-3.5" /> เพิ่มแผนกใหม่
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder="รหัส เช่น DEP-11 (เว้นว่างเพื่อ auto)"
                        value={newDeptCode}
                        onChange={(e) => setNewDeptCode(e.target.value.toUpperCase())}
                        className="rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-xs text-gray-900 dark:text-zinc-100 font-mono"
                      />
                      <input
                        type="text"
                        placeholder="ชื่อแผนก เช่น ฝ่ายห้องควบคุมอัตโนมัติ..."
                        value={newDeptName}
                        onChange={(e) => setNewDeptName(e.target.value)}
                        className="sm:col-span-2 rounded-md border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-2 text-xs text-gray-900 dark:text-zinc-100"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddDepartment}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-bold text-xs cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                    >
                      <Plus className="h-3.5 w-3.5" /> บันทึกเพิ่มแผนก
                    </button>
                  </div>

                  {/* List & Delete Table */}
                  <div className="border border-gray-200 dark:border-zinc-700 rounded-lg overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-gray-100 dark:bg-zinc-900 text-gray-600 dark:text-zinc-400 text-[11px] uppercase border-b border-gray-200 dark:border-zinc-700">
                        <tr>
                          <th className="p-2.5 font-bold">รหัสแผนก</th>
                          <th className="p-2.5 font-bold">ชื่อแผนก</th>
                          <th className="p-2.5 font-bold text-center">เครื่องจักรที่ผูก</th>
                          <th className="p-2.5 font-bold text-right">ดำเนินการ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-150 dark:divide-zinc-700 text-xs">
                        {departmentsList.map(dept => {
                          const count = machines.filter(m => m.departmentId === dept.id).length;
                          return (
                            <tr key={dept.id} className="hover:bg-gray-50 dark:hover:bg-zinc-750">
                              <td className="p-2.5 font-mono font-bold text-blue-600 dark:text-blue-400">
                                {dept.id}
                              </td>
                              <td className="p-2.5 font-medium text-gray-900 dark:text-zinc-100">
                                {dept.name}
                              </td>
                              <td className="p-2.5 text-center font-mono">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  count > 0 ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300' : 'bg-gray-100 dark:bg-zinc-700 text-gray-500'
                                }`}>
                                  {count} เครื่อง
                                </span>
                              </td>
                              <td className="p-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDepartment(dept.id, dept.name)}
                                  className="px-2 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 text-red-600 dark:text-red-300 rounded text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 border border-red-200 dark:border-red-900/50"
                                  title="ตัดรายการนี้ออก"
                                >
                                  <Trash2 className="h-3 w-3" /> ตัดรายการออก
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-gray-50 dark:bg-zinc-850 border-t border-gray-200 dark:border-zinc-700 flex justify-end">
              <button
                type="button"
                onClick={() => setShowCatDeptModal(null)}
                className="px-4 py-2 bg-gray-200 dark:bg-zinc-700 hover:bg-gray-300 dark:hover:bg-zinc-600 text-gray-800 dark:text-zinc-200 rounded-md font-bold text-xs cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
