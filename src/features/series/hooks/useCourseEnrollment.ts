"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import authenticationStore from "@/store/AuthenticationStore";
import { courseApi } from "../api/course.api";

/** Whether the signed-in reader owns the course. Shared by the buy card and the lesson list. */
export function useCourseEnrollment(courseId: string) {
  const userId = authenticationStore((state) => state.currentUser)?._id;
  const queryClient = useQueryClient();
  const queryKey = ["course-enrollment", courseId, userId];

  const { data } = useQuery({
    queryKey,
    enabled: Boolean(userId && courseId),
    queryFn: async () => {
      const res = await courseApi.checkEnrollment(courseId);
      if (!res.success) throw new Error(res.message || "Could not check enrollment");
      return Boolean((res.data as { data?: { enrolled?: boolean } })?.data?.enrolled);
    },
  });

  return {
    isEnrolled: Boolean(userId && data),
    markEnrolled: () => queryClient.setQueryData(queryKey, true),
  };
}
