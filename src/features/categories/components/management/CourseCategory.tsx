"use client";
import convertDate from "@/common/datetime";
import { toast } from "sonner";
import loadingStore from "@/store/LoadingStore";
import { courseCategoryApi } from "@/features/categories/api/courseCategory.api";
import { Edit, Plus, Trash2, Eye, X, BookOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { TextAreaCustom } from "@/components/common/TextAreaCustom";
import AdminSearchInput from "@/components/admin/AdminSearchInput";
import AdminPagination from "@/components/admin/AdminPagination";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import EmptyState from "@/components/admin/EmptyState";
import TableSkeleton from "@/components/admin/TableSkeleton";

type CourseCategoryType = {
  _id: string;
  name: string;
  slug: string;
  description: string;
  background_image: string;
  createdAt: string;
};

const CourseCategory = () => {
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedItem, setSelectedItem] = useState<CourseCategoryType | null>(
    null,
  );
  const [categories, setCategories] = useState<CourseCategoryType[]>([]);
  const [page, setPage] = useState(1);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const itemsPerPage = 15;
  const changeLoad = loadingStore((state) => state.changeLoad);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        changeLoad();
        setIsDataLoading(true);
        const response = await courseCategoryApi.getCourseCategories();
        if (response.success) {
          setCategories(response.data.categories || (response.data as any));
        } else throw new Error(response.message);
      } catch (error: any) {
        toast.error(error?.response?.data?.message || error?.message);
      } finally {
        changeLoad();
        setIsDataLoading(false);
      }
    };
    fetchCategories();
  }, []);

  const [formData, setFormData] = useState({
    _id: "",
    name: "",
    slug: "",
    description: "",
  });

  const filteredCategories = categories.filter((cat) =>
    cat.name.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  const totalPages = Math.ceil(filteredCategories.length / itemsPerPage);
  const startIndex = (page - 1) * itemsPerPage;
  const currentCategories = filteredCategories.slice(
    startIndex,
    startIndex + itemsPerPage,
  );

  useEffect(() => {
    setPage(1);
  }, [searchTerm]);

  const openModal = (type: string, item: CourseCategoryType | null = null) => {
    setModalType(type);
    setSelectedItem(item);
    setFormData(
      item
        ? {
            _id: item._id,
            name: item.name || "",
            slug: item.slug,
            description: item.description || "",
          }
        : { _id: "", name: "", slug: "", description: "" },
    );
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setSelectedItem(null);
    setFormData({ _id: "", name: "", slug: "", description: "" });
  };

  const handleAddCategory = async () => {
    if (!formData.name.trim()) {
      toast.error("Category name cannot be empty");
    } else {
      changeLoad();
      try {
        const newCategory = await courseCategoryApi.createCourseCategory({
          name: formData.name,
          slug:
            formData.slug || formData.name.toLowerCase().replace(/\s+/g, "-"),
          description: formData.description,
        });
        if (newCategory.success || newCategory.data?.category) {
          // Adjust depending on axios interceptor wrapping structure
          setCategories([
            ...categories,
            newCategory.data?.category || (newCategory.data as any),
          ]);

          toast.success("Course category added successfully");
        } else throw new Error(newCategory.message);
      } catch (error: any) {
        toast.error(error?.message);
      } finally {
        setShowModal(false);
        changeLoad();
      }
    }
  };

  const handleEditCategory = () => {
    if (!formData.name.trim()) {
      toast.error("Category name cannot be empty");
      return;
    }
    changeLoad();
    courseCategoryApi
      .updateCourseCategory(selectedItem?._id as string, {
        name: formData.name,
        slug: formData.slug || formData.name.toLowerCase().replace(/\s+/g, "-"),
        description: formData.description,
      })
      .then((response) => {
        if (response.success || response.data?.category) {
          const updatedCategory =
            response.data?.category || (response.data as any);
          setCategories(
            categories.map((cat) =>
              cat._id === selectedItem?._id ? updatedCategory : cat,
            ),
          );

          toast.success("Course category updated successfully");
        } else throw new Error(response.message);
      })
      .catch((error) => {
        toast.error(error?.message);
      })
      .finally(() => {
        setShowModal(false);
        changeLoad();
      });
  };

  const handleDeleteCategory = (id: string) => {
    changeLoad();
    courseCategoryApi
      .deleteCourseCategory(id)
      .then((response) => {
        if (response.success) {
          setCategories((prev) => prev.filter((cat) => cat._id !== id));
          toast.success("Course category deleted successfully");
        } else throw new Error(response.message || "Error deleting category");
      })
      .catch((error) => {
        toast.error(error?.message || "Error deleting category");
      })
      .finally(() => changeLoad());
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            Course Categories
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage system course categories
          </p>
        </div>
        <button
          onClick={() => openModal("add")}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-primary-foreground bg-primary rounded-lg hover:bg-primary/90 transition-colors focus:outline-none focus:ring-2 focus:ring-admin-primary-ring"
        >
          <Plus size={16} />
          Add Category
        </button>
      </div>

      <AdminSearchInput
        value={searchTerm}
        onChange={setSearchTerm}
        placeholder="Search course categories..."
      />

      <p className="text-sm text-muted-foreground">
        {filteredCategories.length} categories
        {searchTerm && (
          <span className="text-muted-foreground">
            {" "}
            (filtered from {categories.length} total)
          </span>
        )}
      </p>

      <div className="bg-background rounded-xl border border-border shadow-admin-sm overflow-hidden">
        {isDataLoading ? (
          <TableSkeleton columns={5} rows={6} />
        ) : currentCategories.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={
              searchTerm
                ? "No categories found"
                : "No course categories yet"
            }
            description={
              searchTerm
                ? "Try changing your search terms"
                : "Start by adding the first category"
            }
            actionLabel={!searchTerm ? "Add Category" : undefined}
            onAction={!searchTerm ? () => openModal("add") : undefined}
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
                      Category Name
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden lg:table-cell">
                      Description
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Background
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden lg:table-cell">
                      Created Date
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {currentCategories.map((category, index) => (
                    <tr
                      key={category._id}
                      className="hover:bg-muted/50 transition-colors duration-100"
                    >
                      <td className="px-4 py-3.5 text-sm text-muted-foreground font-medium">
                        {startIndex + index + 1}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-sm font-medium text-foreground">
                          {category.name}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 lg:hidden truncate max-w-xs">
                          {category.description}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 hidden lg:table-cell">
                        <div className="text-sm text-muted-foreground max-w-[16rem] truncate">
                          {category.description}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <a
                          href={
                            category.background_image ||
                            `/background/category/${category._id}.jpg`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-admin-primary hover:underline text-sm"
                        >
                          <Eye size={14} /> Xem
                        </a>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-muted-foreground hidden lg:table-cell whitespace-nowrap">
                        {convertDate(category.createdAt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => openModal("edit", category)}
                            className="p-2 rounded-lg text-admin-primary hover:bg-admin-primary-light transition-colors"
                            title="Edit"
                          >
                            <Edit size={16} />
                          </button>
                          <button
                            onClick={() => setConfirmDelete(category._id)}
                            className="p-2 rounded-lg text-red-500 hover:bg-red-500/10 transition-colors"
                            title="Delete"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="sm:hidden divide-y divide-border">
              {currentCategories.map((category, index) => (
                <div
                  key={category._id}
                  className="p-4 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-foreground">
                        {category.name}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                        {category.description}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {convertDate(category.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button aria-label="Edit"
                        onClick={() => openModal("edit", category)}
                        className="p-2 rounded-lg text-admin-primary hover:bg-admin-primary-light"
                      >
                        <Edit size={16} />
                      </button>
                      <button aria-label="Delete"
                        onClick={() => setConfirmDelete(category._id)}
                        className="p-2 rounded-lg text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 size={16} />
                      </button>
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
        onConfirm={() => confirmDelete && handleDeleteCategory(confirmDelete)}
        title="Delete course category"
        message="Are you sure you want to delete this category? This action cannot be undone."
        confirmText="Delete"
        variant="danger"
      />

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-background/50 backdrop-blur-sm"
            onClick={closeModal}
          />
          <div className="relative bg-background rounded-xl shadow-xl w-full max-w-md animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-border">
              <h3 className="text-lg font-semibold text-foreground">
                {modalType === "add"
                  ? "Add new category"
                  : "Edit category"}
              </h3>
              <button aria-label="Close"
                onClick={closeModal}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-muted-foreground hover:bg-muted transition-colors"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground/80 mb-1.5">
                  Category Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  className="w-full px-3 py-2.5 text-sm border border-border rounded-lg focus:outline-none focus:border-admin-primary focus:ring-2 focus:ring-admin-primary-ring transition-all"
                  placeholder="Enter category name"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground/80 mb-1.5">
                  Description
                </label>
                <TextAreaCustom
                  id="description"
                  value={formData.description}
                  onChange={(e: any) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  rows={3}
                  placeholder="Description of this course category"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground/80 mb-1.5">
                  Slug
                </label>
                <input
                  disabled
                  type="text"
                  value={formData.slug}
                  className="w-full px-3 py-2.5 text-sm border border-border rounded-lg bg-muted/30 text-muted-foreground"
                  placeholder="Slug will be generated automatically"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 px-4 py-3.5 bg-muted/30 rounded-b-xl border-t border-border">
              <button
                onClick={closeModal}
                className="px-4 py-2 text-sm font-medium text-foreground/80 bg-background border border-border rounded-lg hover:bg-muted/30 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={
                  modalType === "add" ? handleAddCategory : handleEditCategory
                }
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

export default CourseCategory;
