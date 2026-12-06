"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Copy,
  Edit3,
  KeyRound,
  Plus,
  RefreshCw,
  School,
  UserCheck,
  UserX,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Modal } from "./ui/modal";
import { Profile, SchoolClass, Subject, SubstituteAssignment } from "@/types/database";

interface PrincipalTeachersClientProps {
  teachers: Profile[];
  classes: SchoolClass[];
  subjects: Subject[];
  substituteAssignments?: SubstituteAssignment[];
}

export function PrincipalTeachersClient({
  teachers,
  classes,
  subjects,
  substituteAssignments = [],
}: PrincipalTeachersClientProps) {
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [proxyModalOpen, setProxyModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Profile | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [resetBanner, setResetBanner] = useState<{
    fullName: string;
    identifier: string;
    email: string;
    newPassword: string;
  } | null>(null);
  const [proxyForm, setProxyForm] = useState({
    classId: classes[0]?.id || "",
    substituteTeacherId: teachers.find((t) => t.is_active !== false)?.id || "",
  });

  const [createdCreds, setCreatedCreds] = useState<{
    fullName: string;
    employeeId: string;
    email: string;
    password: string;
    assignedClassLabels: string[];
  } | null>(null);

  const [addForm, setAddForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    assignedClassIds: classes[0] ? [classes[0].id] : ([] as string[]),
    assignedSubjectIds: [] as string[],
  });

  const [newClassForm, setNewClassForm] = useState({
    grade: "Class 6",
    section: "B",
  });

  const [editForm, setEditForm] = useState({
    fullName: "",
    phone: "",
    assignedClassIds: [] as string[],
    assignedSubjectIds: [] as string[],
  });

  const classMap = new Map(classes.map((c) => [c.id, `${c.grade}-${c.section}`]));
  const subjectMap = new Map(subjects.map((s) => [s.id, `${s.code} (${s.name})`]));

  function toggleItem(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }

  async function handleAddTeacher(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setCreatedCreds(null);
    try {
      const res = await fetch("/api/teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(addForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to add teacher.");
        return;
      }
      setCreatedCreds({
        fullName: data.teacher.full_name,
        employeeId: data.credentials.employeeId,
        email: data.credentials.email,
        password: data.credentials.password,
        assignedClassLabels: data.credentials.assignedClassLabels || [],
      });
      setAddOpen(false);
      setAddForm({
        fullName: "",
        email: "",
        phone: "",
        assignedClassIds: classes[0] ? [classes[0].id] : [],
        assignedSubjectIds: [],
      });
      router.refresh();
    } catch {
      setErrorMsg("Network error adding teacher.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleCopyCredentials() {
    if (!createdCreds) return;
    const text = `Teacher: ${createdCreds.fullName}\nLogin ID: ${createdCreds.employeeId}\nEmail: ${createdCreds.email}\nPassword: ${createdCreds.password}\nAssigned Classes: ${createdCreds.assignedClassLabels.join(", ")}`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleCreateClass(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newClassForm),
      });
      if (res.ok) {
        setClassModalOpen(false);
        router.refresh();
      }
    } finally {
      setSubmitting(false);
    }
  }

  function openEdit(t: Profile) {
    setEditingTeacher(t);
    setEditForm({
      fullName: t.full_name,
      phone: t.phone || "",
      assignedClassIds: t.assigned_class_ids || [],
      assignedSubjectIds: t.assigned_subject_ids || [],
    });
    setErrorMsg(null);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTeacher) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/teachers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherId: editingTeacher.id,
          fullName: editForm.fullName,
          phone: editForm.phone,
          assignedClassIds: editForm.assignedClassIds,
          assignedSubjectIds: editForm.assignedSubjectIds,
        }),
      });
      if (!res.ok) {
        setErrorMsg("Failed to update teacher.");
        return;
      }
      setEditingTeacher(null);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(t: Profile) {
    await fetch("/api/teachers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        teacherId: t.id,
        isActive: t.is_active === false ? true : false,
      }),
    });
    router.refresh();
  }

  async function handleResetPassword(t: Profile) {
    setResettingId(t.id);
    setErrorMsg(null);
    setResetBanner(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType: "teacher", targetId: t.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to reset password.");
        return;
      }
      setResetBanner({
        fullName: data.fullName || t.full_name,
        identifier: data.identifier || t.employee_id || t.email,
        email: data.email || t.email,
        newPassword: data.newPassword,
      });
    } finally {
      setResettingId(null);
    }
  }

  async function handleAssignProxy(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/teachers/substitute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(proxyForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to assign proxy teacher.");
        return;
      }
      setProxyModalOpen(false);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Manage Teachers</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Add faculty with auto-generated login credentials &amp; assign across all{" "}
            {classes.length} classes
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setErrorMsg(null);
              setProxyModalOpen(true);
            }}
          >
            <RefreshCw className="h-4 w-4" />
            Assign Proxy Teacher for Today
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setClassModalOpen(true)}
          >
            <School className="h-4 w-4" />
            Add Class / Section
          </Button>
          <Button size="sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Teacher
          </Button>
        </div>
      </div>

      {/* Password Reset Banner */}
      {resetBanner && (
        <Card
          data-testid="teacher-password-reset-card"
          className="border-amber-500/50 bg-amber-500/10"
        >
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-semibold text-sm">
                <KeyRound className="h-4 w-4" />
                Password Reset: {resetBanner.fullName}
              </div>
              <p className="text-slate-700 dark:text-slate-200 font-mono">
                ID: <strong>{resetBanner.identifier}</strong> • Email:{" "}
                <strong>{resetBanner.email}</strong> • New Temporary Password:{" "}
                <strong>{resetBanner.newPassword}</strong>
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                navigator.clipboard?.writeText(
                  `Teacher: ${resetBanner.fullName}\nID: ${resetBanner.identifier}\nEmail: ${resetBanner.email}\nNew Password: ${resetBanner.newPassword}`
                );
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Copied!" : "Copy New Password"}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Active Proxy / Substitute Assignments Today */}
      {substituteAssignments.length > 0 && (
        <Card className="border-sky-500/40 bg-sky-500/5">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
              <RefreshCw className="h-3.5 w-3.5" />
              Today&apos;s Active Proxy / Substitute Assignments ({substituteAssignments.length})
            </div>
            <div className="flex flex-wrap gap-2">
              {substituteAssignments.map((sa) => {
                const subT = teachers.find((t) => t.id === sa.substitute_teacher_id);
                return (
                  <Badge key={sa.id} variant="info" className="text-xs py-1">
                    {classMap.get(sa.class_id) || sa.class_id} →{" "}
                    {subT?.full_name || sa.substitute_teacher_id} ({sa.date})
                  </Badge>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Copyable Teacher Credentials Card */}
      {createdCreds && (
        <Card
          data-testid="teacher-credentials-card"
          className="border-emerald-500/50 bg-emerald-500/10"
        >
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold text-sm">
                <CheckCircle2 className="h-4 w-4" />
                Teacher Account Created: {createdCreds.fullName}
              </div>
              <p className="text-slate-700 dark:text-slate-200 font-mono">
                Login ID: <strong>{createdCreds.employeeId}</strong> • Email:{" "}
                <strong>{createdCreds.email}</strong> • Temporary Password:{" "}
                <strong>{createdCreds.password}</strong>
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                Assigned Class(es):{" "}
                <strong>{createdCreds.assignedClassLabels.join(", ") || "None"}</strong>
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={handleCopyCredentials}>
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Copied!" : "Copy Teacher Credentials"}
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {teachers.map((t) => {
          const isActive = t.is_active !== false;
          const assignedClasses = (t.assigned_class_ids || [])
            .map((cid) => classMap.get(cid))
            .filter(Boolean);
          const assignedSubjects = (t.assigned_subject_ids || [])
            .map((sid) => subjectMap.get(sid))
            .filter(Boolean);

          return (
            <Card
              key={t.id}
              className={!isActive ? "opacity-70 border-rose-500/40" : ""}
            >
              <CardHeader className="pb-3 flex flex-row items-start justify-between gap-2 space-y-0">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-base">{t.full_name}</CardTitle>
                    {t.employee_id && (
                      <Badge variant="default" className="text-[10px] font-mono">
                        {t.employee_id}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {t.email}
                  </p>
                  {t.phone && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.phone}
                    </p>
                  )}
                </div>
                <Badge variant={isActive ? "success" : "danger"}>
                  {isActive ? "ACTIVE" : "INACTIVE"}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div>
                  <span className="font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                    Class Teacher Assignment:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {assignedClasses.length > 0 ? (
                      assignedClasses.map((label) => (
                        <Badge key={label} variant="info">
                          {label}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-slate-400">None assigned</span>
                    )}
                  </div>
                </div>

                <div>
                  <span className="font-semibold text-slate-500 dark:text-slate-400 block mb-1">
                    Assigned Subjects:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {assignedSubjects.length > 0 ? (
                      assignedSubjects.map((label) => (
                        <Badge key={label} variant="default">
                          {label}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-slate-400">None assigned</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => openEdit(t)}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={resettingId === t.id}
                    onClick={() => handleResetPassword(t)}
                    title="Generate new temporary password"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    {resettingId === t.id ? "Resetting..." : "Reset Password"}
                  </Button>
                  <Button
                    size="sm"
                    variant={isActive ? "destructive" : "default"}
                    className="flex-1"
                    onClick={() => handleToggleActive(t)}
                  >
                    {isActive ? (
                      <>
                        <UserX className="h-3.5 w-3.5" />
                        Deactivate
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-3.5 w-3.5" />
                        Activate
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Add Teacher Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add New Teacher & Generate Credentials"
        description="Select one or more classes across Class 1–12 and assign subjects."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleAddTeacher} className="space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {errorMsg}
            </div>
          )}
          <div className="space-y-1">
            <label className="text-xs font-semibold">Full Name *</label>
            <Input
              required
              placeholder="e.g., Mr. Rajeshwar Mishra"
              value={addForm.fullName}
              onChange={(e) => setAddForm({ ...addForm, fullName: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Email *</label>
              <Input
                type="email"
                required
                placeholder="teacher@dpmsgwalior.edu.in"
                value={addForm.email}
                onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">10-Digit Phone *</label>
              <Input
                required
                placeholder="9826012345"
                value={addForm.phone}
                onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
              />
            </div>
          </div>

          {/* All Classes Multi-Select */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold">
              Assign Class(es) — All School Classes ({classes.length})
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-40 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
              {classes.map((c) => {
                const checked = addForm.assignedClassIds.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className="flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs cursor-pointer hover:border-emerald-500/50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setAddForm({
                          ...addForm,
                          assignedClassIds: toggleItem(addForm.assignedClassIds, c.id),
                        })
                      }
                    />
                    <span className="truncate font-medium">
                      {c.grade}-{c.section}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold">Assign Subject(s)</label>
            <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto">
              {subjects.map((sub) => {
                const checked = addForm.assignedSubjectIds.includes(sub.id);
                return (
                  <label
                    key={sub.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 p-2 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setAddForm({
                          ...addForm,
                          assignedSubjectIds: toggleItem(
                            addForm.assignedSubjectIds,
                            sub.id
                          ),
                        })
                      }
                    />
                    <span className="truncate">
                      {sub.code} — {sub.name}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? "Generating Credentials..." : "Create Teacher & Generate Password"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create Class / Section Modal */}
      <Modal
        open={classModalOpen}
        onClose={() => setClassModalOpen(false)}
        title="Add New Class / Section"
      >
        <form onSubmit={handleCreateClass} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Grade</label>
              <select
                value={newClassForm.grade}
                onChange={(e) =>
                  setNewClassForm({ ...newClassForm, grade: e.target.value })
                }
                className="flex h-10 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                {Array.from({ length: 12 }, (_, i) => `Class ${i + 1}`).map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Section</label>
              <select
                value={newClassForm.section}
                onChange={(e) =>
                  setNewClassForm({ ...newClassForm, section: e.target.value })
                }
                className="flex h-10 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
              >
                <option value="A">Section A</option>
                <option value="B">Section B</option>
                <option value="C">Section C</option>
                <option value="D">Section D</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setClassModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Creating..." : "Add Class"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Teacher Modal */}
      <Modal
        open={Boolean(editingTeacher)}
        onClose={() => setEditingTeacher(null)}
        title={`Edit Teacher — ${editingTeacher?.full_name || ""}`}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Full Name</label>
              <Input
                required
                value={editForm.fullName}
                onChange={(e) =>
                  setEditForm({ ...editForm, fullName: e.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Phone</label>
              <Input
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold">Class Teacher Sections</label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-36 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
              {classes.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-800 px-2 py-1 text-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={editForm.assignedClassIds.includes(c.id)}
                    onChange={() =>
                      setEditForm({
                        ...editForm,
                        assignedClassIds: toggleItem(editForm.assignedClassIds, c.id),
                      })
                    }
                  />
                  <span>
                    {c.grade}-{c.section}
                  </span>
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold">Subjects</label>
            <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto">
              {subjects.map((sub) => (
                <label
                  key={sub.id}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 p-2 text-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={editForm.assignedSubjectIds.includes(sub.id)}
                    onChange={() =>
                      setEditForm({
                        ...editForm,
                        assignedSubjectIds: toggleItem(
                          editForm.assignedSubjectIds,
                          sub.id
                        ),
                      })
                    }
                  />
                  <span className="truncate">{sub.code} — {sub.name}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingTeacher(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Updating..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign Proxy / Substitute Teacher Modal */}
      <Modal
        open={proxyModalOpen}
        onClose={() => setProxyModalOpen(false)}
        title="Assign Proxy Teacher for Today"
        description="Temporarily allow another active teacher to mark today's attendance register for a class."
      >
        <form onSubmit={handleAssignProxy} className="space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
              {errorMsg}
            </div>
          )}
          <div className="space-y-1">
            <label className="text-xs font-semibold">Class &amp; Section *</label>
            <select
              required
              value={proxyForm.classId}
              onChange={(e) =>
                setProxyForm({ ...proxyForm, classId: e.target.value })
              }
              className="flex h-10 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.grade}-{c.section}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold">Substitute / Proxy Teacher *</label>
            <select
              required
              value={proxyForm.substituteTeacherId}
              onChange={(e) =>
                setProxyForm({
                  ...proxyForm,
                  substituteTeacherId: e.target.value,
                })
              }
              className="flex h-10 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm"
            >
              {teachers
                .filter((t) => t.is_active !== false)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name} ({t.employee_id || t.email})
                  </option>
                ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setProxyModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Assigning..." : "Assign Proxy for Today"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
