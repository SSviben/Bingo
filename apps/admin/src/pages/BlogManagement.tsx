import UpdateWebsiteDialog from '@/components/UpdateWebsiteDialog';
import { Button } from '@/components/ui/button';
import { useBlogPosts, useWebsiteUpdate } from '@/hooks/useBlogPosts';
import { BlogPost } from '@/types';
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const TH =
  'px-6 py-4 text-left text-xs font-semibold text-gray-very-dark uppercase tracking-wider';
const TD = 'px-6 py-4 text-sm text-text-primary';

const formatDate = (value: string | null) =>
  value ? new Date(value).toLocaleDateString() : '—';

const BlogManagement: React.FC = () => {
  const navigate = useNavigate();
  const { posts, isLoading, error, deletePost } = useBlogPosts();
  const { updateWebsite, isUpdating } = useWebsiteUpdate();
  const [actionError, setActionError] = useState<string | null>(null);
  const [askUpdate, setAskUpdate] = useState(false);

  const handleDelete = async (post: BlogPost) => {
    const warning = post.draft
      ? `Delete the draft "${post.title}"?`
      : `Delete "${post.title}"? Once the website is updated, it is gone from the site and its link stops working.`;
    if (!confirm(warning)) return;

    setActionError(null);
    try {
      await deletePost(post.id);
      if (!post.draft) setAskUpdate(true);
    } catch (failure) {
      setActionError(
        failure instanceof Error ? failure.message : 'The post could not be deleted'
      );
    }
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold text-primary-blue">Blog</h1>
        <div className="flex gap-3">
          <Button
            onClick={updateWebsite}
            disabled={isUpdating}
            variant="outline"
            size="pill"
          >
            {isUpdating ? 'Starting...' : 'Update Website'}
          </Button>
          <Button
            onClick={() => navigate('/blog/new')}
            variant="primaryGreen"
            size="pill"
          >
            + New Post
          </Button>
        </div>
      </div>

      <p className="text-sm text-text-secondary mb-6">
        Published posts appear on the website, but only after the website is
        updated. When you have finished your changes, press Update Website;
        it takes a few minutes.
      </p>

      {(error || actionError) && (
        <div className="bg-red-50 border-l-4 border-error text-error px-4 py-3 rounded-md mb-6">
          {actionError || error}
        </div>
      )}

      {isLoading ? (
        <div className="text-center py-8">Loading posts...</div>
      ) : (
        <div className="bg-white rounded-lg shadow-md overflow-hidden border border-gray-light-medium">
          <table className="min-w-full divide-y divide-gray-light-medium">
            <thead className="bg-gray-very-light">
              <tr>
                <th className={TH}>Title</th>
                <th className={TH}>Tags</th>
                <th className={TH}>Status</th>
                <th className={TH}>Published</th>
                <th className={TH}>Last edited</th>
                <th className={TH}>Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-light-medium">
              {posts.length === 0 && (
                <tr>
                  <td colSpan={6} className={`${TD} text-center`}>
                    No posts yet.
                  </td>
                </tr>
              )}
              {posts.map(post => (
                <tr
                  key={post.id}
                  className="hover:bg-gray-very-light transition-colors align-top"
                >
                  <td className={TD}>
                    <div className="font-medium">{post.title}</div>
                    <div className="text-xs text-text-secondary">/blog/{post.slug}</div>
                  </td>
                  <td className={TD}>{post.tags.join(', ') || '—'}</td>
                  <td className="px-6 py-4">
                    <span
                      className={`px-2 py-1 text-xs rounded-full font-medium ${
                        post.draft
                          ? 'bg-gray-light text-gray-very-dark'
                          : 'bg-bingo-mint text-bingo-forest'
                      }`}
                    >
                      {post.draft ? 'Draft' : 'Published'}
                    </span>
                  </td>
                  <td className={TD}>{formatDate(post.published_at)}</td>
                  <td className={TD}>{formatDate(post.updated_at)}</td>
                  <td className="px-6 py-4 text-sm font-medium space-x-2">
                    <button
                      onClick={() => navigate(`/blog/${post.id}`)}
                      className="text-bingo-sky hover:text-bingo-navy transition-colors"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(post)}
                      className="text-error hover:text-red-700 transition-colors"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <UpdateWebsiteDialog open={askUpdate} onClose={() => setAskUpdate(false)} />
    </div>
  );
};

export default BlogManagement;
