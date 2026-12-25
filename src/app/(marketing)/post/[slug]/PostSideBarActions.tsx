"use client";
import { useCallback, useEffect, useState } from "react";
import {
  Heart,
  MessageCircle,
  Share2,
  Plus,
  Bookmark,
  Check,
} from "lucide-react";
import authenticationStore from "@/store/AuthenticationStore";
import { apiClient } from "@/lib/api/axios";
import { toast } from "sonner";
import Link from "next/link";
import { ArticleVersionAction } from "@/features/article/versioning/components/ArticleVersionAction";
import { SaveToCollectionModal } from "@/features/collections";
import { useTranslation } from "@/app/hook/useTranslation";

export interface PostSidebarActionsProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  postData: any;
  variant?: "floating" | "inline" | "both";
}

interface SharedState {
  isLiked?: boolean;
  likeCount?: number;
  isBookmarked?: boolean;
}

const SYNC_EVENT = "openidear:post-actions";

export default function PostSidebarActions({
  postData,
  variant = "both",
}: PostSidebarActionsProps) {
  const { t } = useTranslation();
  const currentUser = authenticationStore((state) => state.currentUser);
  const setIsAuthenFromDisplay = authenticationStore((state) => state.setIsAuthenFromDisplay);

  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isLiked, setIsLiked] = useState(() => {
    if (currentUser?._id && Array.isArray(postData?.likes)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return postData.likes.some((id: any) =>
        typeof id === "object" ? id?._id === currentUser._id : id === currentUser._id
      );
    }
    return false;
  });
  const [isBookmarked, setIsBookmarked] = useState(() => {
    if (currentUser?._id && Array.isArray(postData?.marked)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return postData.marked.some((id: any) =>
        typeof id === "object" ? id?._id === currentUser._id : id === currentUser._id
      );
    }
    return false;
  });
  const [isFollowed, setIsFollowed] = useState(false);
  const [likeCount, setLikeCount] = useState(postData?.likes?.length || 0);
  const [commentCount, setCommentCount] = useState(postData?.comments?.length || 0);
  const [displayFloating, setDisplayFloating] = useState(false);

  // The page shows these actions up to three times; all of them follow the same state
  const shareState = (detail: SharedState) =>
    window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { ...detail, postId: postData._id } }));

  useEffect(() => {
    const onSync = (event: Event) => {
      const detail = (event as CustomEvent<SharedState & { postId: string }>).detail;
      if (detail.postId !== postData?._id) return;
      if (detail.isLiked !== undefined) setIsLiked(detail.isLiked);
      if (detail.likeCount !== undefined) setLikeCount(detail.likeCount);
      if (detail.isBookmarked !== undefined) setIsBookmarked(detail.isBookmarked);
    };
    window.addEventListener(SYNC_EVENT, onSync);
    return () => window.removeEventListener(SYNC_EVENT, onSync);
  }, [postData?._id]);

  const handleLike = async () => {
    if (!currentUser?._id) {
      toast.info(t("component.article.signInToLike", "Please sign in to like this post"));
      setIsAuthenFromDisplay(true);
      return;
    }
    try {
      const res = await apiClient.post(`/comments/voteLike/${postData._id}`);

      if (res.status !== 200) {
        throw new Error(`HTTP error! status: ${res.status}`);
      }
      const { postLike } = res.data;
      if (postLike) {
        shareState({ isLiked: true, likeCount: likeCount + 1 });
        toast.success(t("component.article.postLiked", "Post liked!"));
      } else {
        shareState({ isLiked: false, likeCount: Math.max(0, likeCount - 1) });
        toast.info(t("component.article.postUnliked", "Post unliked"));
      }
    } catch {
      toast.error(t("component.article.likeError", "Error when liking post"));
    }
  };

  const handleBookmark = () => {
    if (!currentUser?._id) {
      toast.info(t("component.article.signInToSave", "Please sign in to save articles to collections"));
      setIsAuthenFromDisplay(true);
      return;
    }
    setIsSaveModalOpen(true);
  };

  const handleFollow = async () => {
    if (!currentUser?._id) {
      toast.info(t("component.article.signInToFollow", "Please sign in to follow authors"));
      setIsAuthenFromDisplay(true);
      return;
    }
    try {
      const res = await apiClient.patch(`/post/followUser?postId=${postData._id}`);

      if (res.status !== 200) {
        throw new Error(`HTTP error! status: ${res.status}`);
      }
      const { isFollowed: followed } = res.data;
      if (followed) {
        toast.success(t("component.article.authorFollowed", "Author followed successfully"));
      } else {
        toast.info(t("component.article.authorUnfollowed", "Author unfollowed successfully"));
      }
      setIsFollowed(followed);
    } catch {
      toast.error(t("component.article.followError", "Error when following author"));
    }
  };

  const handleShare = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (navigator.share) {
      try {
        await navigator.share({
          title: postData?.title || "Article on OpenIdear",
          url,
        });
        return;
      } catch (err: unknown) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if ((err as any)?.name === "AbortError") return;
      }
    }
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = url;
        textarea.style.position = "fixed";
        textarea.style.left = "-9999px";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      toast.success(t("component.article.shareCopied", "Article link copied to clipboard!"));
    } catch {
      toast.info(url);
    }
  };

  const handleCommentScroll = () => {
    const el =
      document.getElementById("comments") ||
      document.getElementById("comment-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
      setTimeout(() => {
        const textarea = el.querySelector("textarea");
        if (textarea) {
          (textarea as HTMLTextAreaElement).focus();
        }
      }, 400);
    }
  };

  useEffect(() => {
    const getStatus = async () => {
      if (!currentUser?._id || !postData?._id) return;
      try {
        const res = await apiClient.get(`/post/getSideInformation?postId=${postData._id}`);

        if (res.status === 200) {
          const { isLiked: liked, isBookmarked: marked, isFollowed: followed } = res.data;
          setIsLiked(Boolean(liked));
          setIsBookmarked(Boolean(marked));
          setIsFollowed(Boolean(followed));
        }
      } catch {
        // Silently continue if offline or guest
      }
    };

    getStatus();
  }, [currentUser?._id, postData?._id]);

  const handleScroll = useCallback(() => {
    // Along the whole article, and gone once the actions at its end are in view
    const end = document.getElementById("article-end")?.getBoundingClientRect().top ?? Infinity;
    setDisplayFloating(window.scrollY > 500 && end > window.innerHeight * 0.75);
  }, []);

  useEffect(() => {
    if (variant === "inline") return;
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, [handleScroll, variant]);

  const renderInlineActions = () => (
    <div className="flex items-center flex-wrap gap-2 text-muted-foreground">
      {/* Like Button */}
      <button
        type="button"
        onClick={handleLike}
        className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          isLiked
            ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 font-semibold"
            : "border border-border bg-card text-foreground hover:bg-accent"
        }`}
        title={isLiked ? t("component.article.unlike", "Unlike article") : t("component.article.like", "Like article")}
      >
        <Heart size={16} aria-hidden="true" className={isLiked ? "fill-rose-500 text-rose-500" : ""} />
        <span>{likeCount}</span>
      </button>

      {/* Save to Collection Button */}
      <button
        type="button"
        onClick={handleBookmark}
        className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          isBookmarked
            ? "bg-primary/10 text-primary border border-primary/30 font-semibold"
            : "border border-border bg-card text-foreground hover:bg-accent"
        }`}
        title={isBookmarked ? t("component.article.saved", "Saved") : t("component.article.save", "Save to Collection")}
      >
        <Bookmark size={16} aria-hidden="true" className={isBookmarked ? "fill-primary text-primary" : ""} />
        <span>{isBookmarked ? t("component.article.saved", "Saved") : t("component.article.save", "Save")}</span>
      </button>

      {/* Comments Button */}
      <button
        type="button"
        onClick={handleCommentScroll}
        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        title={t("component.article.jumpToComments", "Jump to Comments")}
      >
        <MessageCircle size={16} aria-hidden="true" />
        <span>{commentCount}</span>
      </button>

      {/* Share Button */}
      <button
        type="button"
        onClick={handleShare}
        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        title={t("component.article.share", "Share article")}
      >
        <Share2 size={16} aria-hidden="true" />
        <span>{t("component.article.share", "Share")}</span>
      </button>
    </div>
  );

  const renderFloatingSidebar = () => {
    if (!displayFloating) return null;

    return (
      <div className="hidden xl:flex fixed left-8 top-1/2 -translate-y-1/2 flex-col items-center gap-4 z-30 p-2.5 rounded-full bg-background/80 backdrop-blur-md border border-border/60 shadow-lg shadow-black/5 dark:shadow-black/40 animate-in fade-in slide-in-from-left-4 duration-300">
        {/* Like Button */}
        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={handleLike}
            className={`p-2.5 rounded-full cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              isLiked
                ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                : "hover:bg-muted text-muted-foreground hover:text-foreground"
            }`}
            title={isLiked ? t("component.article.unlike", "Unlike article") : t("component.article.like", "Like article")}
          >
            <Heart size={18} className={isLiked ? "fill-current" : ""} />
          </button>
          <span className="mt-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {likeCount}
          </span>
        </div>

        {/* Author Avatar with Follow pill */}
        {postData?.author && (
          <div className="relative group">
            <Link
              href={`/profile/${postData.author.username || postData.author.name}`}
              className="block w-9 h-9 rounded-full overflow-hidden ring-2 ring-border hover:ring-primary transition-all cursor-pointer shadow-xs"
              title={`View ${postData.author.name || postData.author.username}'s profile`}
            >
              {postData.author.avatar || postData.author.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={postData.author.avatar || postData.author.avatarUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-full items-center justify-center bg-primary/10 text-sm font-semibold uppercase text-primary"
                >
                  {(postData.author.name || postData.author.username)?.[0]}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={handleFollow}
              className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center text-white transition-transform hover:scale-110 cursor-pointer ${
                isFollowed ? "bg-emerald-500 hover:bg-emerald-600" : "bg-primary hover:bg-primary/90"
              }`}
              title={isFollowed ? t("component.article.unfollow", "Unfollow") : t("component.article.follow", "Follow")}
            >
              {isFollowed ? <Check size={10} /> : <Plus size={10} />}
            </button>
          </div>
        )}

        {/* Save to Collection Button */}
        <button
          type="button"
          onClick={handleBookmark}
          title={isBookmarked ? t("component.article.saved", "Saved") : t("component.article.save", "Save to Collection")}
          className={`p-2.5 rounded-full cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            isBookmarked
              ? "bg-primary/15 text-primary"
              : "hover:bg-muted text-muted-foreground hover:text-foreground"
          }`}
        >
          <Bookmark size={18} className={isBookmarked ? "fill-current" : ""} />
        </button>

        {/* Comments Button */}
        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={handleCommentScroll}
            className="p-2.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title={t("component.article.jumpToComments", "Jump to Comments")}
          >
            <MessageCircle size={18} />
          </button>
          <span className="mt-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {commentCount}
          </span>
        </div>

        {/* Version History Button */}
        {postData?.slug && (
          <ArticleVersionAction
            slug={postData.slug}
            postId={postData._id}
            currentVersion={postData.latestVersion || postData.currentVersionId?.version || "1.0"}
            currentContent={postData.content || postData.text || ""}
            authorId={postData.author?._id || postData.author}
            variant="sidebar"
          />
        )}

        {/* Share Button */}
        <button
          type="button"
          onClick={handleShare}
          className="p-2.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title={t("component.article.share", "Share article")}
        >
          <Share2 size={18} />
        </button>
      </div>
    );
  };

  return (
    <>
      {variant !== "floating" && renderInlineActions()}
      {variant !== "inline" && renderFloatingSidebar()}

      {/* ── Save To Collection Modal ── */}
      <SaveToCollectionModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        articleId={postData._id}
        articleTitle={postData.title}
        onSaveStateChange={(isSavedInAny) => shareState({ isBookmarked: isSavedInAny })}
      />
    </>
  );
}
