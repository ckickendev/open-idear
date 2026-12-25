"use client";
import { getErrorMessage } from "@/lib/feedback";
import { ENV } from "@/api/const";
import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Settings, User, Lock, Bell, Feather, Plug, Save, X } from "lucide-react";
import authenticationStore from "@/store/AuthenticationStore";
import { toast } from "sonner";
import loadingStore from "@/store/LoadingStore";
import axios from "axios";
import convertDate from "@/common/datetime";
import { ClaudeConnectorSettings } from "@/features/connector/components/ClaudeConnectorSettings";
import { WritingStyleSettings } from "@/features/writing-style/components/WritingStyleSettings";

// ─── Schemas ──────────────────────────────
const profileSchema = z.object({
  name: z.string().min(1, "Name is required").max(100, "Max 100 characters"),
  bio: z.string().max(500, "Max 500 characters").optional(),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(6, "Minimum 6 characters"),
    newPassword: z.string().min(6, "Minimum 6 characters"),
    confirmPassword: z.string().min(6, "Minimum 6 characters"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

type ProfileForm = z.infer<typeof profileSchema>;
type PasswordForm = z.infer<typeof passwordSchema>;

// ─── Section Wrapper ──────────────────────
const SettingsSection: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
}> = ({ icon, title, description, children }) => (
  <div className="bg-background dark:bg-card rounded-2xl border border-border dark:border-border overflow-hidden">
    <div className="px-6 py-5 border-b border-border dark:border-border">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
          {icon}
        </div>
        <div>
          <h2 className="text-base font-bold text-foreground dark:text-white">
            {title}
          </h2>
          <p className="text-xs text-muted-foreground dark:text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
    </div>
    <div className="p-6">{children}</div>
  </div>
);

// ─── Field Row ────────────────────────────
const FieldRow: React.FC<{
  label: string;
  children: React.ReactNode;
  error?: string;
}> = ({ label, children, error }) => (
  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4 py-4 border-b border-border dark:border-border/50 last:border-0">
    <label className="text-sm font-medium text-muted-foreground dark:text-muted-foreground pt-2">
      {label}
    </label>
    <div className="sm:col-span-2">
      {children}
      {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
    </div>
  </div>
);

// ─── Main Component ───────────────────────
export default function ProfileSettingsPage() {
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [notifications, setNotifications] = useState({
    email: true,
    push: false,
    marketing: false,
  });

  const currentUser = authenticationStore((state) => state.currentUser);
  const updateCurrentUser = authenticationStore(
    (state) => state.updateCurrentUser,
  );
  const changeLoad = loadingStore((state) => state.changeLoad);

  const profileForm = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: currentUser?.name || "",
      bio: currentUser?.bio || "",
    },
  });

  const passwordForm = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const handleProfileSave = async (data: ProfileForm) => {
    setSavingProfile(true);
    try {
      const token = localStorage.getItem("access_token");
      if (!token) {
        toast.error("Please sign in again to save this change.");
        return;
      }
      axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
      const res = await axios.patch(
        `${ENV.ROOT_API}/user/updateProfile`,
        { data },
      );
      if (res.status === 200) {
        toast.success("Profile updated successfully!");
        updateCurrentUser({ name: data.name, bio: data.bio });
        setEditingProfile(false);
      }
    } catch (error: any) {
      toast.error(getErrorMessage(error, "Failed to update profile"));
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (data: PasswordForm) => {
    setSavingPassword(true);
    try {
      const token = localStorage.getItem("access_token");
      if (!token) {
        toast.error("Please sign in again to save this change.");
        return;
      }
      axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
      const res = await axios.patch(
        `${ENV.ROOT_API}/user/changePassword`,
        {
          currentPassword: data.currentPassword,
          newPassword: data.newPassword,
        },
      );
      if (res.status === 200) {
        toast.success("Password updated successfully!");
        passwordForm.reset();
      }
    } catch (error: any) {
      toast.error(
        getErrorMessage(error, "Failed to change password"),
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const inputClass =
    "w-full px-3.5 py-2.5 text-sm bg-background dark:bg-accent border border-border dark:border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-ring/40 focus:border-primary dark:focus:border-primary text-foreground dark:text-white transition-all placeholder:text-muted-foreground dark:placeholder:text-muted-foreground";
  const readonlyClass =
    "w-full px-3.5 py-2.5 text-sm bg-muted/30 dark:bg-accent/50 border border-border dark:border-border rounded-xl text-muted-foreground dark:text-muted-foreground cursor-not-allowed";

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl font-bold text-foreground dark:text-white flex items-center gap-2">
          <Settings
            size={24}
            className="text-blue-600 dark:text-blue-400"
          />
          Settings
        </h1>
        <p className="text-sm text-muted-foreground dark:text-muted-foreground mt-1">
          Manage your account preferences
        </p>
      </div>

      {/* Profile Information */}
      <SettingsSection
        icon={<User size={18} />}
        title="Profile Information"
        description="Update your personal details"
      >
        <form onSubmit={profileForm.handleSubmit(handleProfileSave)}>
          <FieldRow label="Registration Date">
            <input
              type="text"
              readOnly
              className={readonlyClass}
              value={convertDate(currentUser.createdAt?.toString() || "")}
            />
          </FieldRow>

          <FieldRow
            label="Full Name"
            error={profileForm.formState.errors.name?.message}
          >
            {editingProfile ? (
              <input
                {...profileForm.register("name")}
                type="text"
                className={inputClass}
                placeholder="Your full name"
              />
            ) : (
              <input
                type="text"
                readOnly
                className={readonlyClass}
                value={currentUser.name || ""}
              />
            )}
          </FieldRow>

          <FieldRow label="Username">
            <input
              type="text"
              readOnly
              className={readonlyClass}
              value={String(currentUser.username || "")}
            />
          </FieldRow>

          <FieldRow label="Email">
            <input
              type="email"
              readOnly
              className={readonlyClass}
              value={String(currentUser.email || "")}
            />
          </FieldRow>

          <FieldRow
            label="Bio"
            error={profileForm.formState.errors.bio?.message}
          >
            {editingProfile ? (
              <textarea
                {...profileForm.register("bio")}
                className={`${inputClass} min-h-[80px] resize-none`}
                placeholder="Tell us about yourself..."
              />
            ) : (
              <div className={readonlyClass}>
                {currentUser.bio || (
                  <span className="italic text-muted-foreground">
                    No bio set
                  </span>
                )}
              </div>
            )}
          </FieldRow>

          <FieldRow label="Account Status">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${currentUser.activate
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                : "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
                }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${currentUser.activate ? "bg-emerald-500" : "bg-amber-500"}`}
              />
              {currentUser.activate ? "Activated" : "Not Activated"}
            </span>
          </FieldRow>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-4">
            {editingProfile ? (
              <>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-primary hover:bg-primary/90 disabled:bg-blue-400 text-primary-foreground text-sm font-medium rounded-xl transition-colors cursor-pointer"
                >
                  <Save size={14} />
                  {savingProfile ? "Saving..." : "Save Changes"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProfile(false);
                    profileForm.reset({
                      name: currentUser.name || "",
                      bio: currentUser.bio || "",
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-muted dark:bg-accent hover:bg-muted dark:hover:bg-accent text-foreground/80 dark:text-muted-foreground/70 text-sm font-medium rounded-xl transition-colors cursor-pointer"
                >
                  <X size={14} /> Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingProfile(true);
                  profileForm.reset({
                    name: currentUser.name || "",
                    bio: currentUser.bio || "",
                  });
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-medium rounded-xl transition-colors cursor-pointer"
              >
                Edit Profile
              </button>
            )}
          </div>
        </form>
      </SettingsSection>

      {/* Change Password */}
      <SettingsSection
        icon={<Lock size={18} />}
        title="Change Password"
        description="Update your login credentials"
      >
        <form onSubmit={passwordForm.handleSubmit(handlePasswordSave)}>
          <FieldRow
            label="Current Password"
            error={passwordForm.formState.errors.currentPassword?.message}
          >
            <input
              {...passwordForm.register("currentPassword")}
              type="password"
              className={inputClass}
              placeholder="••••••••"
            />
          </FieldRow>

          <FieldRow
            label="New Password"
            error={passwordForm.formState.errors.newPassword?.message}
          >
            <input
              {...passwordForm.register("newPassword")}
              type="password"
              className={inputClass}
              placeholder="••••••••"
            />
          </FieldRow>

          <FieldRow
            label="Confirm Password"
            error={passwordForm.formState.errors.confirmPassword?.message}
          >
            <input
              {...passwordForm.register("confirmPassword")}
              type="password"
              className={inputClass}
              placeholder="••••••••"
            />
          </FieldRow>

          <div className="pt-4">
            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-primary hover:bg-primary/90 disabled:bg-blue-400 text-primary-foreground text-sm font-medium rounded-xl transition-colors cursor-pointer"
            >
              <Lock size={14} />
              {savingPassword ? "Updating..." : "Update Password"}
            </button>
          </div>
        </form>
      </SettingsSection>

      {/* Writing Style */}
      <div id="writing-style" className="scroll-mt-24">
        <SettingsSection
          icon={<Feather size={18} />}
          title="Writing Style"
          description="Teach the AI to write like you"
        >
          <WritingStyleSettings />
        </SettingsSection>
      </div>

      {/* Claude Connector */}
      <SettingsSection
        icon={<Plug size={18} />}
        title="Claude Connector"
        description="Write in Claude and save drafts to OpenIdear"
      >
        <ClaudeConnectorSettings />
      </SettingsSection>

      {/* Notification Preferences */}
      <SettingsSection
        icon={<Bell size={18} />}
        title="Notifications"
        description="Choose what updates you receive"
      >
        <div className="space-y-4">
          {[
            {
              key: "email" as const,
              label: "Email Notifications",
              desc: "Receive updates about your courses and posts via email",
            },
            {
              key: "push" as const,
              label: "Push Notifications",
              desc: "Get instant alerts in your browser",
            },
            {
              key: "marketing" as const,
              label: "Marketing Emails",
              desc: "Tips, product updates, and promotional content",
            },
          ].map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between py-3 border-b border-border dark:border-border/50 last:border-0"
            >
              <div>
                <p className="text-sm font-medium text-foreground dark:text-white">
                  {item.label}
                </p>
                <p className="text-xs text-muted-foreground dark:text-muted-foreground">
                  {item.desc}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notifications[item.key]}
                aria-label={item.label}
                onClick={() =>
                  setNotifications((prev) => ({
                    ...prev,
                    [item.key]: !prev[item.key],
                  }))
                }
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 cursor-pointer ${notifications[item.key]
                  ? "bg-blue-600"
                  : "bg-muted dark:bg-accent"
                  }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-background shadow-sm transition-transform duration-200 ${notifications[item.key] ? "translate-x-6" : "translate-x-1"
                    }`}
                />
              </button>
            </div>
          ))}
        </div>
      </SettingsSection>
    </div>
  );
}
