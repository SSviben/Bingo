import BlogPostForm from '@/components/BlogPostForm';
import UpdateWebsiteDialog from '@/components/UpdateWebsiteDialog';
import { useBlogPosts } from '@/hooks/useBlogPosts';
import { BlogPostInput } from '@/types';
import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

const BlogPostEditor: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const { posts, isLoading, isSaving, error, createPost, updatePost } =
    useBlogPosts();
  const [askUpdate, setAskUpdate] = useState(false);

  const post = id ? posts.find(candidate => candidate.id === id) : undefined;
  const backToList = () => navigate('/blog');

  const handleSave = async (input: BlogPostInput) => {
    const affectsWebsite = !input.draft || (post ? !post.draft : false);

    if (post) {
      await updatePost({ id: post.id, changes: input });
    } else {
      await createPost(input);
    }

    if (affectsWebsite) {
      setAskUpdate(true);
    } else {
      toast.success('Draft saved.');
      backToList();
    }
  };

  const missing = id && !isLoading && !post && !askUpdate;

  return (
    <div className="p-6">
      <h1 className="text-3xl font-bold text-primary-blue mb-6">
        {id ? 'Edit Post' : 'New Post'}
      </h1>

      {(error || missing) && (
        <div className="bg-red-50 border-l-4 border-error text-error px-4 py-3 rounded-md mb-6">
          {error || 'This post no longer exists.'}
        </div>
      )}

      {id && isLoading && <div className="py-8">Loading post...</div>}

      {(!id || post) && (
        <BlogPostForm
          key={post?.id ?? 'new'}
          post={post}
          isSaving={isSaving || askUpdate}
          onSave={handleSave}
          onCancel={backToList}
        />
      )}

      <UpdateWebsiteDialog open={askUpdate} onClose={backToList} />
    </div>
  );
};

export default BlogPostEditor;
