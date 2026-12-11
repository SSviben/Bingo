import RichTextEditor from '@/components/RichTextEditor';
import { Button } from '@/components/ui/button';
import { blogService, mediaUrl, withMediaHost } from '@/services/blogService';
import { BlogPost, BlogPostInput } from '@/types';
import React, { useRef, useState } from 'react';

const FIELD =
  'w-full px-3 py-2 border border-gray-light-medium rounded-md focus:outline-none focus:ring-2 focus:ring-primary-green';
const LABEL = 'block text-sm font-medium text-text-secondary mb-2';
const HINT = 'mt-2 text-xs text-text-secondary';
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const EMPTY_BODY = /^(<p>\s*<\/p>)*$/;

interface BlogPostFormProps {
  post?: BlogPost;
  isSaving: boolean;
  onSave: (input: BlogPostInput) => Promise<void>;
  onCancel: () => void;
}

const BlogPostForm: React.FC<BlogPostFormProps> = ({
  post,
  isSaving,
  onSave,
  onCancel,
}) => {
  const coverInput = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(post?.title ?? '');
  const [slug, setSlug] = useState(post?.slug ?? '');
  const [description, setDescription] = useState(post?.description ?? '');
  const [tags, setTags] = useState(post?.tags.join(', ') ?? '');
  const [coverImage, setCoverImage] = useState(post?.cover_image ?? null);
  const [body, setBody] = useState(() => withMediaHost(post?.body ?? ''));
  const [isUploading, setIsUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const isPublished = post ? !post.draft : false;

  const handleCover = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setFormError(null);
    setIsUploading(true);
    try {
      setCoverImage(await blogService.uploadImage(file));
    } catch (failure) {
      setFormError(
        failure instanceof Error ? failure.message : 'The image upload failed'
      );
    } finally {
      setIsUploading(false);
    }
  };

  const save = async (draft: boolean) => {
    setFormError(null);

    if (!title.trim() || !description.trim()) {
      setFormError('Add a title and a summary.');
      return;
    }
    if (EMPTY_BODY.test(body.trim())) {
      setFormError('Write the article before saving.');
      return;
    }
    if (slug && !SLUG.test(slug)) {
      setFormError(
        'The web address can only use lowercase letters, numbers and hyphens.'
      );
      return;
    }

    try {
      await onSave({
        title: title.trim(),
        ...(slug && { slug }),
        description: description.trim(),
        body,
        tags: tags
          .split(',')
          .map(tag => tag.trim())
          .filter(Boolean),
        cover_image: coverImage,
        draft,
      });
    } catch (failure) {
      setFormError(failure instanceof Error ? failure.message : 'Failed to save');
    }
  };

  return (
    <div className="max-w-4xl">
      <div className="mb-4">
        <label className={LABEL}>Title</label>
        <input
          type="text"
          maxLength={200}
          value={title}
          onChange={e => setTitle(e.target.value)}
          className={FIELD}
        />
      </div>

      <div className="mb-4">
        <label className={LABEL}>Web address</label>
        <div className="flex items-center gap-2">
          <span className="text-sm text-text-secondary">/blog/</span>
          <input
            type="text"
            maxLength={120}
            value={slug}
            onChange={e => setSlug(e.target.value.trim().toLowerCase())}
            placeholder="made from the title when left empty"
            className={FIELD}
          />
        </div>
        {isPublished && (
          <p className={HINT}>
            Changing this breaks links to the post that were already shared.
          </p>
        )}
      </div>

      <div className="mb-4">
        <label className={LABEL}>Summary</label>
        <textarea
          rows={2}
          maxLength={300}
          value={description}
          onChange={e => setDescription(e.target.value)}
          className={FIELD}
        />
        <p className={HINT}>
          One or two sentences. Shown on the blog page, in Google results and in
          link previews on social media.
        </p>
      </div>

      <div className="mb-4">
        <label className={LABEL}>Tags</label>
        <input
          type="text"
          value={tags}
          onChange={e => setTags(e.target.value)}
          placeholder="healthy habits, health challenge"
          className={FIELD}
        />
        <p className={HINT}>
          Separate tags with commas. The first two show on the blog page.
        </p>
      </div>

      <div className="mb-4">
        <label className={LABEL}>Cover image (optional)</label>
        {coverImage && (
          <img
            src={mediaUrl(coverImage) ?? ''}
            alt=""
            className="mb-2 max-h-56 rounded-md border border-gray-light-medium"
          />
        )}
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isUploading}
            onClick={() => coverInput.current?.click()}
          >
            {isUploading ? 'Uploading...' : coverImage ? 'Replace' : 'Upload image'}
          </Button>
          {coverImage && (
            <button
              type="button"
              onClick={() => setCoverImage(null)}
              className="text-sm text-error hover:text-red-700"
            >
              Remove
            </button>
          )}
        </div>
        <input
          ref={coverInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={handleCover}
        />
        <p className={HINT}>
          Shown at the top of the post, on the blog page and in link previews. A
          wide image (about 1200 × 630) works best.
        </p>
      </div>

      <div className="mb-4">
        <label className={LABEL}>Article</label>
        <RichTextEditor content={body} onChange={setBody} />
      </div>

      {formError && (
        <div className="bg-red-50 border-l-4 border-error text-error px-4 py-2 rounded-md mb-4 text-sm">
          {formError}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          variant="primaryGreen"
          disabled={isSaving || isUploading}
          onClick={() => save(false)}
        >
          {isPublished ? 'Save changes' : 'Publish'}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={isSaving || isUploading}
          onClick={() => save(true)}
        >
          {isPublished ? 'Unpublish (back to draft)' : 'Save draft'}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
};

export default BlogPostForm;
