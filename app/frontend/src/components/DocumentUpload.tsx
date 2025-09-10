import React, { useState, useRef } from 'react';
import {
  Box,
  Paper,
  Typography,
  LinearProgress,
  Chip,
  Stack
} from '@mui/material';
import {
  CloudUpload as CloudUploadIcon,
  Description as DescriptionIcon,
  Image as ImageIcon,
  TableChart as TableChartIcon
} from '@mui/icons-material';

import { documentService } from '../services/documentService';
import { SnackbarSeverity } from '../types';

interface DocumentUploadProps {
  onDocumentUploaded: () => void;
  onShowSnackbar: (message: string, severity?: SnackbarSeverity) => void;
  loading: boolean;
}

const DocumentUpload: React.FC<DocumentUploadProps> = ({
  onDocumentUploaded,
  onShowSnackbar,
  loading
}) => {
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploading, setIsUploading] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const file = files[0];
    
    try {
      setIsUploading(true);
      setUploadProgress(0);

      await documentService.uploadDocument(file, (progress) => {
        setUploadProgress(progress);
      });

      onDocumentUploaded();
      onShowSnackbar(`Successfully uploaded ${file.name}`, 'success');
    } catch (error) {
      onShowSnackbar(
        `Failed to upload ${file.name}: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'error'
      );
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleClick = () => {
    if (loading || isUploading) return;
    fileInputRef.current?.click();
  };


  const supportedFormats = [
    { label: 'PDF', icon: <DescriptionIcon />, color: 'error' as const },
    { label: 'Images', icon: <ImageIcon />, color: 'primary' as const },
    { label: 'CSV', icon: <TableChartIcon />, color: 'secondary' as const },
    { label: 'Text', icon: <DescriptionIcon />, color: 'default' as const }
  ];

  return (
    <Paper
      onClick={handleClick}
      sx={{
        p: 4,
        textAlign: 'center',
        cursor: loading || isUploading ? 'default' : 'pointer',
        border: '2px dashed',
        borderColor: 'grey.300',
        backgroundColor: 'background.paper',
        transition: 'all 0.3s ease',
        '&:hover': {
          borderColor: loading || isUploading ? 'grey.300' : 'primary.main',
          backgroundColor: loading || isUploading ? 'background.paper' : 'action.hover'
        }
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.svg,.csv,.txt"
        onChange={(e) => handleFileSelect(e.target.files)}
        style={{ display: 'none' }}
      />
      
      <CloudUploadIcon 
        sx={{ 
          fontSize: 48, 
          color: 'text.secondary',
          mb: 2 
        }} 
      />
      
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Click to select a file
      </Typography>

      {isUploading && (
        <Box sx={{ mb: 3 }}>
          <Typography variant="body2" sx={{ mb: 1 }}>
            Uploading... {uploadProgress}%
          </Typography>
          <LinearProgress 
            variant="determinate" 
            value={uploadProgress}
            sx={{ height: 8, borderRadius: 4 }}
          />
        </Box>
      )}

      <Typography variant="subtitle2" sx={{ mb: 2 }}>
        Supported formats:
      </Typography>
      
      <Stack 
        direction="row" 
        spacing={1} 
        justifyContent="center"
        flexWrap="wrap"
        useFlexGap
      >
        {supportedFormats.map((format) => (
          <Chip
            key={format.label}
            icon={format.icon}
            label={format.label}
            color={format.color}
            variant="outlined"
            size="small"
          />
        ))}
      </Stack>

      <Typography variant="caption" display="block" sx={{ mt: 2, color: 'text.secondary' }}>
        Maximum file size: 10MB
      </Typography>
    </Paper>
  );
};

export default DocumentUpload;
