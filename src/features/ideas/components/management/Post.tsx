"use client";
import convertDate from "@/common/datetime";
import { toast } from "sonner";
import loadingStore from "@/store/LoadingStore";
import { postApi } from "@/features/ideas/api/post.api";
import { categoryApi } from "@/features/categories/api/category.api";
import { Eye, EyeOff, Trash2, FileText, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "@/app/hook/useTranslation";
import Link from "next/link";
import AdminSearchInput from "@/components/admin/AdminSearchInput";
import AdminFilterSelect from "@/components/admin/AdminFilterSelect";
import AdminPagination from "@/components/admin/AdminPagination";
import StatusBadge from "@/components/admin/StatusBadge";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import EmptyState from "@/components/admin/EmptyState";
import TableSkeleton from "@/components/admin/TableSkeleton";

type PostType = {
  _id: string;
  image: { url: string; description?: string };
  title: string;
  description: string;
  author: any;
  category: any;
  published: any;
  views?: number;
  likes?: number;
  createdAt: string;
  content?: string;
  slug?: string;
};

const Post = () => {
  const [posts, setPosts] = useState<PostType[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setPublishedFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [allCategories, setAllCategories] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmDeleteForever, setConfirmDeleteForever] = useState<string | null>(null);
  const [listStatus, setListStatus] = useState<"all" | "trash">("all");
  const [confirmCleanTrash, setConfirmCleanTrash] = useState(false);

  const itemsPerPage = 15;

  const changeLoad = loadingStore((state) => state.changeLoad);
  const { t } = useTranslation();

  useEffect(() => {
    const fetchPosts = async () => {
      try {
        changeLoad();
        setIsDataLoading(true);
        const response = await postApi.getAllPosts(listStatus);
        const categoriesResponse = await categoryApi.getCategories();
        if (categoriesResponse.success) {
          setAllCategories(categoriesResponse.data.categories);
        }
        if (response.success) {
          setPosts(response.data.posts);
        } else throw new Error(response.message);
      } catch (error: any) {
        toast.error(error?.message);
      } finally {
        changeLoad();
        setIsDataLoading(false);
      }
    };
    fetchPosts();
  }, [listStatus]);

  const filteredPosts = posts.filter((post) => {
    const matchesSearch =
      post.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      post.author?.username?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (typeof post.author === "string" &&
        post.author.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesPublished =
      statusFilter === "all" || post.published == (statusFilter == "true");
    const matchesCategory =
      categoryFilter === "all" || post.category?._id === categoryFilter;
    return matchesSearch && matchesPublished && matchesCategory;
  });

  const totalPages = Math.ceil(filteredPosts.length / itemsPerPage);
  const startIndex = (page - 1) * itemsPerPage;
  const currentPosts = filteredPosts.slice(
    startIndex,
    startIndex + itemsPerPage,
  );

  useEffect(() => {
    setPage(1);
  }, [searchTerm, statusFilter, categoryFilter]);

  const hasActiveFilters =
    searchTerm || statusFilter !== "all" || categoryFilter !== "all";

  const resetFilters = () => {
    setSearchTerm("");
    setPublishedFilter("all");
    setCategoryFilter("all");
  };

  const changePostPublished = async (id: string) => {
    try {
      changeLoad();
      const post = posts.find((p) => p._id === id);
      const newPublished = !post?.published;
      const res = await postApi.changePublicManager(id, newPublished);
      if (!res.success) throw new Error(res.message);
      setPosts(
        posts.map((p) =>
          p._id === id ? { ...p, published: newPublished } : p,
        ),
      );
      toast.success(newPublished ? "Post approved successfully" : "Post hidden successfully");
    } catch (error: any) {
      toast.error(error?.message);
    } finally {
      changeLoad();
    }
  };

  const handleDeletePost = (id: string) => {
    changeLoad();
    postApi
      .deletePost(id)
      .then((response) => {
        if (response.success) {
          toast.success("Post deleted successfully");
          const newPosts = posts.filter((post) => post._id !== id);
          setPosts(newPosts);
        } else throw new Error(response.message);
      })
      .catch((error) => {
        toast.error(error?.message);
      })
      .finally(() => changeLoad());
  };

  const handleRestorePost = (id: string) => {
    changeLoad();
    postApi
      .restorePost(id)
      .then((response) => {
        if (response.success) {
          toast.success("Post restored successfully");
          const newPosts = posts.filter((post) => post._id !== id);
          setPosts(newPosts);
        } else throw new Error(response.message);
      })
      .catch((error) => {
        toast.error(error?.message);
      })
      .finally(() => changeLoad());
  };

  const handleDeletePostForever = (id: string) => {
    changeLoad();
    postApi
      .deletePostForever(id)
      .then((response: any) => {
        if (response.success || response.status === 200) {
          toast.success("Post permanently deleted");
          const newPosts = posts.filter((post) => post._id !== id);
          setPosts(newPosts);
        } else throw new Error(response.message || "Failed to permanently delete post");
      })
      .catch((error: any) => {
        toast.error(error?.message || "Failed to permanently delete post");
      })
      .finally(() => {
        changeLoad();
        setConfirmDeleteForever(null);
      });
  };

  const handleCleanTrash = () => {
    changeLoad();
    postApi
      .cleanTrash()
      .then((response: any) => {
        if (response.success || response.status === 200) {
          const deleted = response.data?.deleted ?? 0;
          toast.success(`Trash cleaned! ${deleted} post(s) permanently deleted.`);
          setPosts([]);
        } else throw new Error(response.message || "Failed to clean trash");
      })
      .catch((error: any) => {
        toast.error(error?.message || "Failed to clean trash");
      })
      .finally(() => {
        changeLoad();
        setConfirmCleanTrash(false);
      });
  };

  const statusOptions = [
    { value: "all", label: "All Statuses" },
    { value: "true", label: "Approved" },
    { value: "false", label: "Pending" },
  ];

  const categoryOptions = [
    { value: "all", label: "All Categories" },
    ...allCategories.map((c) => ({ value: c._id, label: c.name })),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold text-foreground">
          Post Management
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Review, manage, and monitor all posts
        </p>
      </div>

      <div className="flex items-center justify-between border-b border-border">
        <div className="flex gap-4">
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
        {listStatus === "trash" && posts.length > 0 && (
          <button
            onClick={() => setConfirmCleanTrash(true)}
            className="mb-1 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white transition-colors font-medium text-xs whitespace-nowrap border border-red-200 dark:border-red-800"
            title="Permanently delete all posts in trash"
          >
            <Sparkles size={13} />
            <span>Clean Trash</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <AdminSearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Search posts..."
        />
        <div className="flex gap-3">
          <AdminFilterSelect
            value={statusFilter}
            onChange={setPublishedFilter}
            options={statusOptions}
          />
          <AdminFilterSelect
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={categoryOptions}
          />
        </div>
      </div>

      {/* Active filters info */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {filteredPosts.length} posts
          {hasActiveFilters && (
            <span className="text-muted-foreground">
              {" "}
              (filtered from {posts.length} total)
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

      {/* Table */}
      <div className="bg-background rounded-xl border border-border shadow-admin-sm overflow-hidden">
        {isDataLoading ? (
          <TableSkeleton columns={6} rows={8} />
        ) : currentPosts.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={
              hasActiveFilters
                ? "No posts found"
                : "No posts yet"
            }
            description={
              hasActiveFilters
                ? "Try changing your filters or search terms"
                : undefined
            }
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-muted/50 border-b border-border">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider w-12">
                      #
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Title
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden lg:table-cell">
                      Author
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden lg:table-cell">
                      Category
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Status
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
                  {currentPosts.map((post, index) => (
                    <tr
                      key={post._id}
                      className="hover:bg-muted/50 transition-colors duration-100"
                    >
                      <td className="px-4 py-3.5 text-sm text-muted-foreground font-medium">
                        {startIndex + index + 1}
                      </td>
                      <td className="px-4 py-3.5">
                        <div>
                          <Link
                            href={`/post/${post.slug}`}
                            className="text-sm font-medium text-foreground hover:text-admin-primary transition-colors line-clamp-1"
                          >
                            {post.title}
                          </Link>
                          <div className="text-xs text-muted-foreground mt-0.5 lg:hidden">
                            {post.author?.username} · {post.category?.name} ·{" "}
                            {convertDate(post.createdAt)}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-muted-foreground hidden lg:table-cell">
                        {post.author?.username}
                      </td>
                      <td className="px-4 py-3.5 hidden lg:table-cell">
                        <StatusBadge variant="neutral">
                          {post.category?.name}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge
                          variant={post.published ? "success" : "warning"}
                          dot
                        >
                          {post.published ? "Approved" : "Pending"}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-muted-foreground hidden lg:table-cell whitespace-nowrap">
                        {convertDate(post.createdAt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {listStatus === "trash" ? (
                            <>
                              <button
                                onClick={() => handleRestorePost(post._id)}
                                className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-admin-primary hover:bg-admin-primary hover:text-white transition-colors font-medium text-xs whitespace-nowrap"
                                title="Restore post"
                              >
                                Restore
                              </button>
                              <button
                                onClick={() => setConfirmDeleteForever(post._id)}
                                className="px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white transition-colors font-medium text-xs whitespace-nowrap flex items-center gap-1"
                                title="Delete forever"
                              >
                                <Trash2 size={13} />
                                <span>Delete forever</span>
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => changePostPublished(post._id)}
                                className={`p-2 rounded-lg transition-colors ${
                                  post.published
                                    ? "text-amber-700 dark:text-amber-400 hover:bg-amber-500/10"
                                    : "text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
                                }`}
                                title={
                                  post.published
                                    ? "Hide post"
                                    : "Approve post"
                                }
                              >
                                {post.published ? (
                                  <EyeOff size={16} />
                                ) : (
                                  <Eye size={16} />
                                )}
                              </button>
                              <button
                                onClick={() => setConfirmDelete(post._id)}
                                className="p-2 rounded-lg text-red-500 hover:bg-red-500/10 transition-colors"
                                title="Delete post"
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

            {/* Mobile Cards */}
            <div className="sm:hidden divide-y divide-border">
              {currentPosts.map((post, index) => (
                <div
                  key={post._id}
                  className="p-4 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <Link
                        href={`/post/${post.slug}`}
                        className="text-sm font-medium text-foreground hover:text-admin-primary line-clamp-2"
                      >
                        {post.title}
                      </Link>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2">
                        <span className="text-xs text-muted-foreground">
                          {post.author?.username}
                        </span>
                        <span className="text-muted-foreground/70">·</span>
                        <span className="text-xs text-muted-foreground">
                          {convertDate(post.createdAt)}
                        </span>
                      </div>
                      <div className="mt-2">
                        <StatusBadge
                          variant={post.published ? "success" : "warning"}
                          dot
                        >
                          {post.published ? "Approved" : "Pending"}
                        </StatusBadge>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {listStatus === "trash" ? (
                        <>
                          <button
                            onClick={() => handleRestorePost(post._id)}
                            className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-admin-primary hover:bg-admin-primary hover:text-white transition-colors font-medium text-xs whitespace-nowrap"
                          >
                            Restore
                          </button>
                          <button
                            onClick={() => setConfirmDeleteForever(post._id)}
                            className="px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white transition-colors font-medium text-xs whitespace-nowrap flex items-center gap-1"
                          >
                            <Trash2 size={13} />
                            <span>Delete forever</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => changePostPublished(post._id)}
                            className={`p-2 rounded-lg ${post.published ? "text-amber-700 dark:text-amber-400 hover:bg-amber-500/10" : "text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"}`}
                          >
                            {post.published ? (
                              <EyeOff size={16} />
                            ) : (
                              <Eye size={16} />
                            )}
                          </button>
                          <button aria-label={t("a11y.delete")}
                            onClick={() => setConfirmDelete(post._id)}
                            className="p-2 rounded-lg text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 size={16} />
                          </button>
                        </>
                      )}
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
        onConfirm={() => confirmDelete && handleDeletePost(confirmDelete)}
        title="Delete post"
        message="Are you sure you want to move this post to trash?"
        confirmText="Move to trash"
        variant="danger"
      />

      <ConfirmDialog
        isOpen={!!confirmDeleteForever}
        onClose={() => setConfirmDeleteForever(null)}
        onConfirm={() =>
          confirmDeleteForever && handleDeletePostForever(confirmDeleteForever)
        }
        title="Delete Post Forever"
        message="Are you sure you want to permanently delete this post? This will permanently remove the post along with all its comments, versions, and translations. This action cannot be undone."
        confirmText="Delete forever"
        variant="danger"
      />

      <ConfirmDialog
        isOpen={confirmCleanTrash}
        onClose={() => setConfirmCleanTrash(false)}
        onConfirm={handleCleanTrash}
        title="Clean Trash"
        message={`Are you sure you want to permanently delete ALL ${posts.length} post(s) in the trash? This will remove every post along with all their comments, versions, likes, and translations. This action cannot be undone.`}
        confirmText="Clean Trash"
        variant="danger"
      />
    </div>
  );
};

export default Post;
