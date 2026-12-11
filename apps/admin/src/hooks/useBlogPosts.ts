import { blogService } from '@/services/blogService';
import { BlogPostInput } from '@/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

const POSTS_KEY = ['blog-posts'];

export const useBlogPosts = () => {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: POSTS_KEY });

  const postsQuery = useQuery({
    queryKey: POSTS_KEY,
    queryFn: () => blogService.getPosts(),
  });

  const createPost = useMutation({
    mutationFn: (post: BlogPostInput) => blogService.createPost(post),
    onSuccess: refresh,
  });

  const updatePost = useMutation({
    mutationFn: ({
      id,
      changes,
    }: {
      id: string;
      changes: Partial<BlogPostInput>;
    }) => blogService.updatePost(id, changes),
    onSuccess: refresh,
  });

  const deletePost = useMutation({
    mutationFn: (id: string) => blogService.deletePost(id),
    onSuccess: refresh,
  });

  return {
    posts: postsQuery.data ?? [],
    isLoading: postsQuery.isLoading,
    isSaving: createPost.isPending || updatePost.isPending,
    error: postsQuery.error instanceof Error ? postsQuery.error.message : null,
    createPost: createPost.mutateAsync,
    updatePost: updatePost.mutateAsync,
    deletePost: deletePost.mutateAsync,
  };
};

export const useWebsiteUpdate = () => {
  const rebuild = useMutation({
    mutationFn: () => blogService.rebuildWebsite(),
    onSuccess: () =>
      toast.success('Website update started. It takes a few minutes.'),
    onError: failure =>
      toast.error(
        failure instanceof Error ? failure.message : 'The website update failed'
      ),
  });

  return {
    updateWebsite: () => rebuild.mutateAsync().catch(() => undefined),
    isUpdating: rebuild.isPending,
  };
};
