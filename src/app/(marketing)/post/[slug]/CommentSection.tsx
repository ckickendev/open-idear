"use client";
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
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [sortBy, setSortBy] = useState("hot");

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

      console.log("Load data comment", response.data.data.comments);

      if (pageNum === 1) {
        setComments(data.comments);
      } else {
        setComments((prev) => [...prev, ...data.comments]);
      }

      setHasMore(data.hasMore);
      setPage(pageNum);
    } catch (error) {
      console.error("Error loading comments:", error);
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
    }
  };

  // Add new comment
  const addComment = async (
    content: string,
    parentCommentId: string | null = null,
  ) => {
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
      console.log("new comment", newComment);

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
    } catch (error) {
      console.error("Error adding comment:", error);
    }
  };

  // Vote on comment
  const voteComment = async (commentId: string) => {
    try {
      // Remove vote
      const response = await axios.post(
        `${ENV.ROOT_API}/comments/vote/${commentId}`,
        {},
        { headers: getHeadersToken() },
      );
      console.log("response.data", response.data);

      const { userVote, score, upvotes } = response.data;
      setComments((prev) =>
        updateCommentScore(prev, commentId, userVote, score, upvotes),
      );
    } catch (error) {
      console.error("Error voting:", error);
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
      {/* Sort controls */}
      <div className="comment-controls flex gap-4 mb-4">
        <span className="font-semibold">{t("component.comment.sortBy", "Sort by:")}</span>
        <button
          onClick={() => setSortBy("hot")}
          className={`px-3 cursor-pointer py-1 rounded ${sortBy === "hot" ? "bg-blue-500 text-white" : "bg-muted"}`}
        >
          {t("component.comment.top", "Top")}
        </button>
        <button
          onClick={() => setSortBy("new")}
          className={`px-3 cursor-pointer py-1 rounded ${sortBy === "new" ? "bg-blue-500 text-white" : "bg-muted"}`}
        >
          {t("component.comment.newest", "Newest")}
        </button>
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
          className="load-more-btn mt-4 px-6 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50"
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
  onReply: (content: string, parentCommentId: string) => void;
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

  const currentUser = authenticationStore((state) => state.currentUser);

  const handleReply = () => {
    if (replyContent.trim()) {
      onReply(replyContent, comment._id);
      setReplyContent("");
      setShowReplyForm(false);
    }
  };

  return (
    <div
      className={`comment-item border-l-2 border-border pl-4 mb-4 ${comment.level > 0 ? "ml-8" : ""}`}
    >
      {/* Comment header */}
      <div className="comment-header flex items-center gap-3 mb-2">
        <Image
          src={comment.author.avatar || "/default-avatar.png"}
          alt={comment.author.username}
          width={32}
          height={32}
          className="w-8 h-8 rounded-full"
        />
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
      <div className="comment-content text-foreground/80 mb-3">
        {comment.content}
      </div>

      <div className="comment-actions flex items-center gap-4 text-sm">
        <div className="vote-buttons flex items-center gap-1">
          <Heart
            className="cursor-pointer"
            fill={
              currentUser?._id && comment.upvotes.includes(currentUser._id as string) ? "red" : "transparent"
            }
            size={20}
            color="red"
            onClick={() => onVote(comment._id)}
          />
          <span className="vote-count font-medium">{comment.voteCount}</span>
        </div>

        {/* Reply button */}
        {comment.level < 10 && (
          <button
            onClick={() => setShowReplyForm(!showReplyForm)}
            className="text-blue-500 hover:text-primary cursor-pointer"
          >
            {t("component.comment.reply", "Reply")}
          </button>
        )}

        {/* Report button */}
        <button className="text-muted-foreground hover:text-foreground cursor-pointer">
          {t("component.comment.report", "Report")}
        </button>
      </div>

      {/* Reply form */}
      {showReplyForm && (
        <div className="reply-form mt-3 p-3 bg-muted/30 rounded">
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
              disabled={!replyContent.trim()}
              className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50 cursor-pointer"
            >
              {t("component.comment.send", "Send")}
            </button>
            <button
              onClick={() => {
                setShowReplyForm(false);
                setReplyContent("");
              }}
              className="px-4 py-2 border border-border rounded hover:bg-muted/30 cursor-pointer"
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
            <button aria-label={t("a11y.close")}
              onClick={() =>
                // Replies just posted here are not part of the server's page order
                onLoadMoreReplies(
                  comment._id,
                  comment.replies.filter((reply) => !reply.isNew).length,
                )
              }
              className="load-more-replies mt-2 text-blue-500 hover:text-primary text-sm cursor-pointer"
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
  onSubmit: (content: string) => Promise<void> | void;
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
      await onSubmit(content);
      setContent("");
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
          className="w-full p-3 border border-border rounded-lg resize-none focus:ring-2 focus:ring-primary focus:border-transparent bg-background text-foreground"
          rows={4}
          maxLength={2000}
        />
        <div className="flex justify-between items-center mt-2">
          <span className="text-sm text-muted-foreground">
            {content.length}/2000 {charUnit}
          </span>
          <button
            type="submit"
            disabled={!content.trim() || isSubmitting}
            className="px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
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
