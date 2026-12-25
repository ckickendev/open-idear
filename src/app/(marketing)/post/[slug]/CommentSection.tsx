"use client";
import { getErrorMessage } from "@/lib/feedback";
import { toast } from "sonner";
import { ENV } from "@/api/const";
// React component example using parsed comment data
import React, { useState, useEffect } from "react";
import axios from "axios";
import { getHeadersToken } from "@/lib/api/axios";
import { Heart } from "lucide-react";
import authenticationStore from "@/store/AuthenticationStore";
import Link from "next/link";
import Image from "next/image";
import { TextAreaCustom } from "@/components/common/TextAreaCustom";
import { CommentSkeleton } from "@/components/ui/Skeletons";
import { useTranslation } from "@/app/hook/useTranslation";

type Comment = {
  _id: string;
  author: {
    _id: string;
    avatar?: string;
    username: string;
  };
  content: string;
  timeAgo: string;
  isEdited?: boolean;
  voteCount: number;
  upvotes: string[];
  replies: Comment[];
  hasMoreReplies?: boolean;
  totalReplies: number;
  level: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any; // for any extra fields
};

function CommentSection({ postId }: { postId: string }) {
  const { t } = useTranslation();
  const currentUser = authenticationStore((state) => state.currentUser);
  const setIsAuthenFromDisplay = authenticationStore((state) => state.setIsAuthenFromDisplay);
  const setAuthenState = authenticationStore((state) => state.setState);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [sortBy, setSortBy] = useState("hot");

  /** Guests get the sign-in form instead of a request that the server refuses. */
  const requireSignIn = () => {
    if (currentUser?._id) return true;
    toast.info(t("feedback.signInFirst"));
    setAuthenState(1);
    setIsAuthenFromDisplay(true);
    return false;
  };

  const showError = (titleKey: string, error: unknown) =>
    toast.error(t(titleKey), {
      description: getErrorMessage(error, t("feedback.tryAgain")),
    });

  // Load comments
  useEffect(() => {
    loadComments();
  }, [postId, sortBy]);

  const loadComments = async (pageNum = 1) => {
    try {
      setLoading(true);
      const response = await axios.get(
        `${ENV.ROOT_API}/comments/getPostComments?postId=${postId}`,
        {
          params: {
            method: "paginated", // Use paginated method for performance
            page: pageNum,
            limit: 10,
            sort: sortBy,
          },
        },
      );

      const { data } = response.data;

      if (pageNum === 1) {
        setComments(data.comments);
      } else {
        setComments((prev) => [...prev, ...data.comments]);
      }

      setHasMore(data.hasMore);
      setPage(pageNum);
    } catch (error) {
      console.error("Error loading comments:", error);
      // The first load is not a user action
      if (pageNum > 1) showError("feedback.commentsLoadFailed", error);
    } finally {
      setLoading(false);
    }
  };

  // Load more replies for a specific comment
  const loadMoreReplies = async (
    commentId: string,
    currentRepliesCount: number,
  ) => {
    try {
      const response = await axios.get(
        `${ENV.ROOT_API}/comments/${commentId}/replies`,
        {
          params: {
            skip: currentRepliesCount,
            limit: 5,
          },
        },
      );

      const { replies, hasMore } = response.data.data;

      // Update the specific comment's replies
      setComments((prev) =>
        prev.map((comment) => {
          if (comment._id === commentId) {
            return {
              ...comment,
              replies: [
                ...comment.replies,
                ...replies.filter(
                  (reply: Comment) =>
                    !comment.replies.some((existing) => existing._id === reply._id),
                ),
              ],
              hasMoreReplies: hasMore,
            };
          }
          return comment;
        }),
      );
    } catch (error) {
      console.error("Error loading more replies:", error);
      showError("feedback.commentsLoadFailed", error);
    }
  };

  // Add new comment. Returns false when it was not saved, so the form keeps the text.
  const addComment = async (
    content: string,
    parentCommentId: string | null = null,
  ): Promise<boolean> => {
    if (!requireSignIn()) return false;
    try {
      const response = await axios.post(
        `${ENV.ROOT_API}/comments/createComment/`,
        {
          content,
          postId,
          parentCommentId,
        },
        { headers: getHeadersToken() },
      );

      const newComment = response.data.data;

      if (parentCommentId) {
        // Add as reply to existing comment
        setComments((prev) =>
          prev.map((comment) => {
            if (comment._id === parentCommentId) {
              return {
                ...comment,
                replies: [...comment.replies, newComment],
                totalReplies: comment.totalReplies + 1,
              };
            }
            return comment;
          }),
        );
      } else {
        // Add as new top-level comment
        setComments((prev) => [newComment, ...prev]);
      }
      toast.success(t(parentCommentId ? "feedback.replyPosted" : "feedback.commentPosted"));
      return true;
    } catch (error) {
      console.error("Error adding comment:", error);
      showError("feedback.commentFailed", error);
      return false;
    }
  };

  // Vote on comment
  const voteComment = async (commentId: string) => {
    if (!requireSignIn()) return;
    try {
      // Remove vote
      const response = await axios.post(
        `${ENV.ROOT_API}/comments/vote/${commentId}`,
        {},
        { headers: getHeadersToken() },
      );

      const { userVote, score, upvotes } = response.data;
      setComments((prev) =>
        updateCommentScore(prev, commentId, userVote, score, upvotes),
      );
      toast.success(t(userVote ? "feedback.commentLiked" : "feedback.commentUnliked"), {
        id: `comment-vote-${commentId}`,
      });
    } catch (error) {
      console.error("Error voting:", error);
      showError("feedback.voteFailed", error);
    }
  };

  // Helper function to update comment score recursively
  const updateCommentScore = (
    comments: Comment[],
    commentId: string,
    userVote: boolean,
    score: number,
    upvotes: string[],
  ): Comment[] => {
    return comments.map((comment: Comment) => {
      if (comment._id === commentId) {
        return { ...comment, userVote: userVote, voteCount: score, upvotes };
      }
      if (comment.replies && comment.replies.length > 0) {
        return {
          ...comment,
          replies: updateCommentScore(
            comment.replies,
            commentId,
            userVote,
            score,
            upvotes,
          ),
        };
      }
      return comment;
    });
  };

  return (
    <div className="comment-section">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
          {t("component.comment.title")}
        </h2>
        {comments.length > 1 && (
          <div
            role="group"
            aria-label={t("component.comment.sortBy", "Sort by:")}
            className="flex rounded-lg bg-muted p-1"
          >
            {[
              { value: "hot", label: t("component.comment.top", "Top") },
              { value: "new", label: t("component.comment.newest", "Newest") },
            ].map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={sortBy === value}
                onClick={() => setSortBy(value)}
                className={`min-h-8 cursor-pointer rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  sortBy === value
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Comment form */}
      <CommentForm onSubmit={(content: string) => addComment(content)} />

      {/* Comments list */}
      <div className="comments-list">
        {loading && comments.length === 0 ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <CommentSkeleton key={idx} />
            ))}
          </div>
        ) : comments.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t("component.comment.empty")}
          </p>
        ) : (
          comments.map((comment) => (
            <CommentItem
              key={comment._id}
              comment={comment}
              onReply={addComment}
              onVote={voteComment}
              onLoadMoreReplies={loadMoreReplies}
            />
          ))
        )}
      </div>

      {/* Load more button */}
      {hasMore && (
        <button
          onClick={() => loadComments(page + 1)}
          disabled={loading}
          className="load-more-btn mt-4 min-h-10 cursor-pointer rounded-lg border border-border px-5 text-sm font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          {loading ? t("component.comment.loading", "Loading...") : t("component.comment.loadMore", "Load more comments")}
        </button>
      )}
    </div>
  );
}

// Individual comment component
type CommentItemProps = {
  comment: Comment;
  onReply: (content: string, parentCommentId: string) => Promise<boolean>;
  onVote: (commentId: string) => void;
  onLoadMoreReplies: (commentId: string, currentRepliesCount: number) => void;
};

function CommentItem({
  comment,
  onReply,
  onVote,
  onLoadMoreReplies,
}: CommentItemProps) {
  const { t } = useTranslation();
  const [showReplyForm, setShowReplyForm] = useState(false);
  const [replyContent, setReplyContent] = useState("");
  const [isReplying, setIsReplying] = useState(false);

  const currentUser = authenticationStore((state) => state.currentUser);

  const isLiked = Boolean(currentUser?._id && comment.upvotes.includes(currentUser._id as string));

  const handleReply = async () => {
    if (!replyContent.trim() || isReplying) return;
    setIsReplying(true);
    const saved = await onReply(replyContent, comment._id);
    setIsReplying(false);
    if (saved) {
      setReplyContent("");
      setShowReplyForm(false);
    }
  };

  return (
    <div
      // Deep threads stop indenting, or a phone would have no room left for the text
      className={`comment-item ${
        comment.level > 0
          ? `mt-4 ${comment.level <= 3 ? "border-l-2 border-border pl-3 sm:pl-5" : ""}`
          : "border-b border-border py-5 last:border-b-0"
      }`}
    >
      {/* Comment header */}
      <div className="comment-header flex items-center gap-3 mb-2">
        {comment.author.avatar ? (
          <Image
            src={comment.author.avatar}
            alt=""
            width={32}
            height={32}
            className="size-8 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold uppercase text-primary"
          >
            {comment.author.username?.[0]}
          </span>
        )}
        <span className="font-semibold text-foreground">
          <Link href={`/profile/${comment?.author?.username}`}>
            {comment.author.username}
          </Link>
        </span>
        <span className="text-muted-foreground text-sm">{comment.timeAgo}</span>
        {comment.isEdited && (
          <span className="text-muted-foreground text-xs">{t("component.comment.edited", "(edited)")}</span>
        )}
      </div>

      {/* Comment content */}
      <div className="comment-content mb-2 whitespace-pre-line text-base leading-relaxed text-foreground wrap-break-word">
        {comment.content}
      </div>

      <div className="comment-actions flex items-center gap-4 text-sm">
        <div className="vote-buttons flex items-center gap-1">
          <button
            type="button"
            onClick={() => onVote(comment._id)}
            aria-pressed={isLiked}
            aria-label={t(isLiked ? "component.comment.unlike" : "component.comment.like")}
            className="-ml-1.5 flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Heart size={18} aria-hidden="true" className={isLiked ? "fill-rose-500 text-rose-500" : ""} />
          </button>
          <span className="vote-count font-medium">{comment.voteCount}</span>
        </div>

        {/* Reply button */}
        {comment.level < 10 && (
          <button
            onClick={() => setShowReplyForm(!showReplyForm)}
            className="min-h-8 cursor-pointer rounded-md font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("component.comment.reply", "Reply")}
          </button>
        )}

      </div>

      {/* Reply form */}
      {showReplyForm && (
        <div className="reply-form mt-3">
          <TextAreaCustom
            id="replyContent"
            value={replyContent}
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            onChange={(e: any) => setReplyContent(e.target.value)}
            rows={3}
            placeholder={t("component.comment.replyPlaceholder", "Write your reply...")}
          />
          <div className="flex gap-2 mt-2">
            <button
              onClick={handleReply}
              disabled={!replyContent.trim() || isReplying}
              className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t("component.comment.send", "Send")}
            </button>
            <button
              onClick={() => {
                setShowReplyForm(false);
                setReplyContent("");
              }}
              className="min-h-10 cursor-pointer rounded-lg px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t("component.comment.cancel", "Cancel")}
            </button>
          </div>
        </div>
      )}

      {/* Replies */}
      {comment.replies && comment.replies.length > 0 && (
        <div className="replies mt-4">
          {comment.replies.map((reply) => (
            <CommentItem
              key={reply._id}
              comment={reply}
              onReply={onReply}
              onVote={onVote}
              onLoadMoreReplies={onLoadMoreReplies}
            />
          ))}

          {/* Load more replies button */}
          {comment.hasMoreReplies && (
            <button
              type="button"
              onClick={() =>
                // Replies just posted here are not part of the server's page order
                onLoadMoreReplies(
                  comment._id,
                  comment.replies.filter((reply) => !reply.isNew).length,
                )
              }
              className="load-more-replies mt-2 min-h-8 cursor-pointer rounded-md text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t("component.comment.viewMoreReplies", { count: comment.totalReplies - comment.replies.length }, `View ${comment.totalReplies - comment.replies.length} more replies`)}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// Comment form component
function CommentForm({
  onSubmit,
  placeholder,
}: {
  onSubmit: (content: string) => Promise<boolean>;
  placeholder?: string;
}) {
  const { t, lang } = useTranslation();
  const [content, setContent] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const effectivePlaceholder =
    placeholder || t("component.comment.placeholder", "Write a comment...");

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!content.trim() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      if (await onSubmit(content)) setContent("");
    } catch (error) {
      console.error("Error submitting comment:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const charUnit = lang === "vi" ? "ký tự" : "characters";

  return (
    <form onSubmit={handleSubmit} className="comment-form mb-6">
      <div className="form-group">
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={effectivePlaceholder}
          aria-label={effectivePlaceholder}
          className="w-full resize-y rounded-lg border border-input bg-background p-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:border-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          rows={3}
          maxLength={2000}
        />
        <div className="flex justify-between items-center mt-2">
          <span className="text-sm tabular-nums text-muted-foreground">
            {content.length > 0 && `${content.length}/2000 ${charUnit}`}
          </span>
          <button
            type="submit"
            disabled={!content.trim() || isSubmitting}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting
              ? t("component.comment.submitting", "Submitting...")
              : t("component.comment.post", "Post Comment")}
          </button>
        </div>
      </div>
    </form>
  );
}

export default CommentSection;
