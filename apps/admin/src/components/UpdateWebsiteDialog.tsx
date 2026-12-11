import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useWebsiteUpdate } from '@/hooks/useBlogPosts';
import React from 'react';

interface UpdateWebsiteDialogProps {
  open: boolean;
  onClose: () => void;
}

const UpdateWebsiteDialog: React.FC<UpdateWebsiteDialogProps> = ({
  open,
  onClose,
}) => {
  const { updateWebsite, isUpdating } = useWebsiteUpdate();

  const handleUpdate = async () => {
    await updateWebsite();
    onClose();
  };

  return (
    <AlertDialog open={open} onOpenChange={isOpen => !isOpen && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Update the website now?</AlertDialogTitle>
          <AlertDialogDescription>
            Your change is saved, but visitors will not see it until the website
            is updated. Updating takes a few minutes. If you have more changes
            to make, choose Later and press Update Website on the Blog page when
            you are done.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isUpdating}>Later</AlertDialogCancel>
          <Button
            variant="primaryGreen"
            disabled={isUpdating}
            onClick={handleUpdate}
          >
            {isUpdating ? 'Starting...' : 'Update now'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default UpdateWebsiteDialog;
