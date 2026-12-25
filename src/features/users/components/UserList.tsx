"use client";
import convertDate from "@/common/datetime";
import { toast } from "sonner";
import loadingStore from "@/store/LoadingStore";
import { userApi } from "@/features/users/api/user.api";
import {
  Edit,
  Plus,
  Trash2,
  X,
  User,
  Shield,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import AdminSearchInput from "@/components/admin/AdminSearchInput";
import AdminFilterSelect from "@/components/admin/AdminFilterSelect";
import AdminPagination from "@/components/admin/AdminPagination";
import StatusBadge from "@/components/admin/StatusBadge";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import EmptyState from "@/components/admin/EmptyState";
import TableSkeleton from "@/components/admin/TableSkeleton";

type UserType = {
  _id: string;
  name: string;
  username: string;
  email: string;
  role: number;
  joinDate: string;
  activate: any;
  avatar?: string;
  phone?: string;
  createdAt?: string;
  postsCount?: number;
};

const UserList = () => {
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedItem, setSelectedItem] = useState<UserType | null>(null);
  const [users, setUsers] = useState<UserType[]>([]);
  const [page, setPage] = useState(1);
  const [roleFilter, setRoleFilter] = useState("all");
  const [activateFilter, setStatusFilter] = useState("all");
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [listStatus, setListStatus] = useState<"all" | "trash">("all");

  const itemsPerPage = 10;
  const changeLoad = loadingStore((state) => state.changeLoad);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        changeLoad();
        setIsDataLoading(true);
        const response = await userApi.getUsersList({ status: listStatus });
        if (response.success) {
          setUsers(response.data.users);
        } else {
          toast.error(response.message || "Failed to load users");
        }
      } catch (error: any) {
        toast.error(error?.message);
      } finally {
        changeLoad();
        setIsDataLoading(false);
      }
    };
    fetchUsers();
  }, [listStatus]);

  const [formData, setFormData] = useState({
    _id: "",
    name: "",
    username: "",
    email: "",
    role: 0,
    activate: "false",
    phone: "",
  });

  const filteredUsers = users.filter((user) => {
    const matchesSearch =
      user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole =
      roleFilter === "all" || user.role.toString() === roleFilter;
    const matchesActivate =
      activateFilter === "all" || user.activate.toString() === activateFilter;
    return matchesSearch && matchesRole && matchesActivate;
  });

  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage);
  const startIndex = (page - 1) * itemsPerPage;
  const currentUsers = filteredUsers.slice(
    startIndex,
    startIndex + itemsPerPage,
  );
  const hasActiveFilters =
    searchTerm || roleFilter !== "all" || activateFilter !== "all";

  useEffect(() => {
    setPage(1);
  }, [searchTerm, roleFilter, activateFilter]);

  const resetFilters = () => {
    setSearchTerm("");
    setRoleFilter("all");
    setStatusFilter("all");
  };

  const openModal = (type: string, item: UserType | null = null) => {
    setModalType(type);
    setSelectedItem(item);
    setFormData(
      item
        ? {
            _id: item._id,
            name: item.name || "",
            username: item.username,
            email: item.email || "",
            role: item.role,
            activate: item.activate,
            phone: item.phone || "",
          }
        : {
            _id: "",
            name: "",
            username: "",
            email: "",
            role: 0,
            activate: "false",
            phone: "",
          },
    );
    setShowModal(true);
  };
  const closeModal = () => {
    setShowModal(false);
    setSelectedItem(null);
    setFormData({
      _id: "",
      name: "",
      username: "",
      email: "",
      role: 0,
      activate: "false",
      phone: "",
    });
  };

  const handleAddUser = async () => {
    if (
      !formData.name.trim() ||
      !formData.username.trim() ||
      !formData.email.trim()
    ) {
      toast.error("Please fill in all required fields");
    } else {
      changeLoad();
      try {
        const newUser = await userApi.createUser({
          name: formData.name,
          username: formData.username,
          email: formData.email,
          role: formData.role,
          activate: formData.activate,
          phone: formData.phone,
        });
        if (newUser.success) {
          setUsers([...users, newUser.data.user]);
          setShowModal(false);
          toast.success("User added successfully");
        } else throw new Error(newUser.message);
      } catch (error: any) {
        setShowModal(false);
        toast.error(error?.message);
      } finally {
        changeLoad();
      }
    }
  };

  const handleEditUser = () => {
    changeLoad();
    if (
      !formData.name.trim() ||
      !formData.username.trim() ||
      !formData.email.trim()
    ) {
      toast.error("Please fill in all required fields");
      changeLoad();
      return;
    }
    userApi
      .updateUser(selectedItem?._id as string, {
        _id: selectedItem?._id,
        name: formData.name,
        username: formData.username,
        email: formData.email,
        role: formData.role,
        activate: formData.activate,
        phone: formData.phone,
      })
      .then((response) => {
        if (response.success) {
          setUsers(
            users.map((u) =>
              u._id === selectedItem?._id ? response.data.user : u,
            ),
          );
          setShowModal(false);
          toast.success("User updated successfully");
        } else throw new Error(response.message);
        changeLoad();
      })
      .catch((error) => {
        toast.error(error?.message);
        changeLoad();
      });
  };

  const handleDeleteUser = (id: string) => {
    changeLoad();
    userApi
      .deleteUser(id)
      .then((response) => {
        if (response.success) {
          setUsers((prev) => prev.filter((u) => u._id !== id));
          toast.success("User deleted successfully");
        } else throw new Error(response.message);
        changeLoad();
      })
      .catch((error) => {
        toast.error(error?.message);
        changeLoad();
      });
  };

  const handleRestoreUser = (id: string) => {
    changeLoad();
    userApi
      .restoreUser(id)
      .then((response) => {
        if (response.success) {
          toast.success("User restored successfully");
          setUsers(users.filter((u) => u._id !== id));
        } else throw new Error(response.message);
        changeLoad();
      })
      .catch((error) => {
        toast.error(error?.message);
        changeLoad();
      });
  };

  const toggleUserStatus = async (userId: string, currentActivate: string) => {
    const newActivate = currentActivate === "true" ? "false" : "true";
    try {
      changeLoad();
      const res = await userApi.toggleUserStatus(userId, {
        activate: newActivate,
      });
      if (!res.success) throw new Error(res.message);
      setUsers(
        users.map((u) =>
          u._id === userId ? { ...u, activate: newActivate } : u,
        ),
      );
      toast.success(
        `${newActivate === "true" ? "Activated" : "Deactivated"} user successfully`,
      );
    } catch (error: any) {
      toast.error(error?.message);
    } finally {
      changeLoad();
    }
  };

  const roleOptions = [
    { value: "all", label: "All Roles" },
    { value: "0", label: "User" },
    { value: "1", label: "Admin" },
  ];
  const statusOptions = [
    { value: "all", label: "All Statuses" },
    { value: "true", label: "Active" },
    { value: "false", label: "Deactivated" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            User Management
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage accounts and permissions
          </p>
        </div>
        <button
          onClick={() => openModal("add")}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-primary-foreground bg-primary rounded-lg hover:bg-primary/90 transition-colors"
        >
          <Plus size={16} /> Add User
        </button>
      </div>

      <div className="flex gap-4 border-b border-border">
        <button
          onClick={() => setListStatus("all")}
          className={`pb-2.5 px-1 text-sm font-medium border-b-2 transition-colors ${
            listStatus === "all"
              ? "border-admin-primary text-admin-primary"
              : "border-transparent text-muted-foreground hover:text-foreground/80 hover:border-border"
          }`}
        >
          All
        </button>
        <button
          onClick={() => setListStatus("trash")}
          className={`pb-2.5 px-1 text-sm font-medium border-b-2 transition-colors ${
            listStatus === "trash"
              ? "border-admin-primary text-admin-primary"
              : "border-transparent text-muted-foreground hover:text-foreground/80 hover:border-border"
          }`}
        >
          Trash
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <AdminSearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Search by name, username or email..."
        />
        <div className="flex gap-3">
          <AdminFilterSelect
            value={roleFilter}
            onChange={setRoleFilter}
            options={roleOptions}
          />
          <AdminFilterSelect
            value={activateFilter}
            onChange={(val) => setStatusFilter(val)}
            options={statusOptions}
          />
        </div>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {filteredUsers.length} users{" "}
          {hasActiveFilters && (
            <span className="text-muted-foreground">
              (filtered from {users.length} total)
            </span>
          )}
        </p>
        {hasActiveFilters && (
          <button
            onClick={resetFilters}
            className="text-sm text-admin-primary hover:underline font-medium"
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="bg-background rounded-xl border border-border shadow-admin-sm overflow-hidden">
        {isDataLoading ? (
          <TableSkeleton columns={6} rows={8} />
        ) : currentUsers.length === 0 ? (
          <EmptyState
            icon={Users}
            title={
              hasActiveFilters
                ? "No users found"
                : "No users yet"
            }
            description={hasActiveFilters ? "Try changing your filters" : undefined}
          />
        ) : (
          <>
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-muted/50 border-b border-border">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider w-12">
                      #
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Info
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden lg:table-cell">
                      Email
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Role
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden lg:table-cell">
                      Joined Date
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {currentUsers.map((user, index) => (
                    <tr
                      key={user._id}
                      className="hover:bg-muted/50 transition-colors duration-100"
                    >
                      <td className="px-4 py-3.5 text-sm text-muted-foreground font-medium">
                        {startIndex + index + 1}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex-shrink-0">
                            {user.avatar ? (
                              <Image
                                src={user.avatar}
                                alt=""
                                width={36}
                                height={36}
                                className="h-9 w-9 rounded-full object-cover"
                                unoptimized
                              />
                            ) : (
                              <div className="h-9 w-9 rounded-full bg-muted flex items-center justify-center">
                                <User className="h-4 w-4 text-muted-foreground" />
                              </div>
                            )}
                          </div>
                          <div>
                            <div className="text-sm font-medium text-foreground">
                              {user.name}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              @{user.username}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 hidden lg:table-cell">
                        <div className="text-sm text-muted-foreground">
                          {user.email}
                        </div>
                        {user.phone && (
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {user.phone}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge
                          variant={user.role === 1 ? "info" : "neutral"}
                        >
                          {user.role === 1 ? (
                            <Shield className="w-3 h-3" />
                          ) : (
                            <User className="w-3 h-3" />
                          )}
                          <span className="ml-1">
                            {user.role === 1 ? "Admin" : "User"}
                          </span>
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge
                          variant={
                            user.activate === true ? "success" : "danger"
                          }
                          dot
                        >
                          {user.activate === true ? "Active" : "Deactivated"}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-muted-foreground hidden lg:table-cell whitespace-nowrap">
                        {convertDate(user.joinDate)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          {listStatus === "trash" ? (
                            <button
                              onClick={() => handleRestoreUser(user._id)}
                              className="px-3 py-1.5 rounded-lg bg-primary/10 text-admin-primary hover:bg-admin-primary hover:text-white transition-colors font-medium text-xs whitespace-nowrap"
                              title="Restore"
                            >
                              Restore
                            </button>
                          ) : (
                            <>
                              <button
                                onClick={() => openModal("edit", user)}
                                className="p-2 rounded-lg text-admin-primary hover:bg-admin-primary-light transition-colors"
                                title="Edit"
                              >
                                <Edit size={16} />
                              </button>
                              <button
                                onClick={() =>
                                  toggleUserStatus(user._id, user.activate)
                                }
                                className={`p-2 rounded-lg transition-colors ${user.activate === true ? "text-red-500 hover:bg-red-500/10" : "text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"}`}
                                title={
                                  user.activate === true
                                    ? "Deactivate"
                                    : "Activate"
                                }
                              >
                                {user.activate === true ? (
                                  <UserX size={16} />
                                ) : (
                                  <UserCheck size={16} />
                                )}
                              </button>
                              <button
                                onClick={() => setConfirmDelete(user._id)}
                                className="p-2 rounded-lg text-red-500 hover:bg-red-500/10 transition-colors"
                                title="Delete"
                              >
                                <Trash2 size={16} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="sm:hidden divide-y divide-border">
              {currentUsers.map((user) => (
                <div
                  key={user._id}
                  className="p-4 hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0">
                      {user.avatar ? (
                        <Image
                          src={user.avatar}
                          alt=""
                          width={40}
                          height={40}
                          className="h-10 w-10 rounded-full object-cover"
                          unoptimized
                        />
                      ) : (
                        <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
                          <User className="h-5 w-5 text-muted-foreground" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-sm font-medium text-foreground">
                            {user.name}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            @{user.username}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {listStatus === "trash" ? (
                            <button
                              onClick={() => handleRestoreUser(user._id)}
                              className="px-3 py-1.5 rounded-lg bg-primary/10 text-admin-primary hover:bg-admin-primary hover:text-white transition-colors font-medium text-xs whitespace-nowrap"
                            >
                              Restore
                            </button>
                          ) : (
                            <>
                              <button aria-label="Edit"
                                onClick={() => openModal("edit", user)}
                                className="p-1.5 rounded-lg text-admin-primary hover:bg-admin-primary-light"
                              >
                                <Edit size={14} />
                              </button>
                              <button aria-label="Delete"
                                onClick={() => setConfirmDelete(user._id)}
                                className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 mt-2">
                        <StatusBadge
                          variant={user.role === 1 ? "info" : "neutral"}
                        >
                          {user.role === 1 ? "Admin" : "User"}
                        </StatusBadge>
                        <StatusBadge
                          variant={
                            user.activate === true ? "success" : "danger"
                          }
                          dot
                        >
                          {user.activate === true ? "Active" : "Disabled"}
                        </StatusBadge>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <AdminPagination
        currentPage={page}
        totalPages={totalPages}
        onPageChange={setPage}
      />
      <ConfirmDialog
        isOpen={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && handleDeleteUser(confirmDelete)}
        title="Delete user"
        message="Are you sure you want to delete this user?"
        confirmText="Delete"
        variant="danger"
      />

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-background/50 backdrop-blur-sm"
            onClick={closeModal}
          />
          <div className="relative bg-background rounded-xl shadow-xl w-full max-w-md animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-border sticky top-0 bg-background rounded-t-xl z-10">
              <h3 className="text-lg font-semibold text-foreground">
                {modalType === "add"
                  ? "Add new user"
                  : "Edit user"}
              </h3>
              <button aria-label="Close"
                onClick={closeModal}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-muted-foreground hover:bg-muted transition-colors"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {[
                {
                  label: "Full Name",
                  key: "name",
                  required: true,
                  placeholder: "Enter full name...",
                },
                {
                  label: "Username",
                  key: "username",
                  required: true,
                  placeholder: "Enter username...",
                },
                {
                  label: "Email",
                  key: "email",
                  required: true,
                  placeholder: "Enter email...",
                  type: "email",
                },
                {
                  label: "Phone Number",
                  key: "phone",
                  placeholder: "Enter phone number...",
                  type: "tel",
                },
              ].map((field) => (
                <div key={field.key}>
                  <label className="block text-sm font-medium text-foreground/80 mb-1.5">
                    {field.label}{" "}
                    {field.required && <span className="text-red-500">*</span>}
                  </label>
                  <input
                    type={field.type || "text"}
                    value={(formData as any)[field.key]}
                    onChange={(e) =>
                      setFormData({ ...formData, [field.key]: e.target.value })
                    }
                    className="w-full px-3 py-2.5 text-sm border border-border rounded-lg focus:outline-none focus:border-admin-primary focus:ring-2 focus:ring-admin-primary-ring transition-all"
                    placeholder={field.placeholder}
                  />
                </div>
              ))}
              <div>
                <label className="block text-sm font-medium text-foreground/80 mb-1.5">
                  Role
                </label>
                <select
                  value={formData.role}
                  className="w-full px-3 py-2.5 text-sm border border-border rounded-lg focus:outline-none focus:border-admin-primary focus:ring-2 focus:ring-admin-primary-ring"
                >
                  <option value="user">User</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground/80 mb-1.5">
                  Status
                </label>
                <select
                  value={formData.activate}
                  onChange={(e) =>
                    setFormData({ ...formData, activate: e.target.value })
                  }
                  className="w-full px-3 py-2.5 text-sm border border-border rounded-lg focus:outline-none focus:border-admin-primary focus:ring-2 focus:ring-admin-primary-ring"
                >
                  <option value="true">Active</option>
                  <option value="false">Deactivated</option>
                </select>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 px-4 py-3.5 bg-muted/30 rounded-b-xl border-t border-border sticky bottom-0">
              <button
                onClick={closeModal}
                className="px-4 py-2 text-sm font-medium text-foreground/80 bg-background border border-border rounded-lg hover:bg-muted/30 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={modalType === "add" ? handleAddUser : handleEditUser}
                className="px-4 py-2 text-sm font-medium text-primary-foreground bg-primary rounded-lg hover:bg-primary/90 transition-colors"
              >
                {modalType === "add" ? "Add new" : "Update"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserList;
