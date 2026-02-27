'use client';

import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';
import { downloadSTL } from '@/lib/three/stlExporter';
import { toast } from 'sonner';

interface ExportButtonProps {
  vertices: number[];
  indices: number[];
  normals?: number[];
  activityName: string;
  variant?: 'default' | 'outline';
  size?: 'default' | 'sm' | 'lg';
}

export default function ExportButton({
  vertices,
  indices,
  normals,
  activityName,
  variant = 'default',
  size = 'lg',
}: ExportButtonProps) {
  const handleExport = () => {
    try {
      // Sanitize filename
      const sanitizedName = activityName
        .replace(/[^a-z0-9]/gi, '_')
        .toLowerCase();
      const filename = `print_my_route_${sanitizedName}`;

      toast.info('Preparing STL file...');

      downloadSTL(vertices, indices, filename, normals);

      toast.success('STL file downloaded successfully!');
    } catch (error) {
      console.error('Error exporting STL:', error);
      toast.error('Failed to export STL file');
    }
  };

  return (
    <Button
      onClick={handleExport}
      variant={variant}
      size={size}
      className="w-full"
    >
      <Download className="mr-2 h-4 w-4" />
      Download STL
    </Button>
  );
}
