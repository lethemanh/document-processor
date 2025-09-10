import React, { useState } from 'react';
import {
  Box,
  Grid,
  Card,
  CardContent,
  CardActions,
  Typography,
  IconButton,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
  Chip
} from '@mui/material';
import {
  Delete as DeleteIcon,
  Visibility as VisibilityIcon,
  Description as DescriptionIcon,
  Image as ImageIcon,
  TableChart as TableChartIcon,
  TextFields as TextFieldsIcon
} from '@mui/icons-material';

import { Document } from '../types';

interface DocumentListProps {
  documents: Document[];
  loading: boolean;
  onDocumentSelect: (documentId: string) => void;
  onDocumentDelete: (documentId: string) => void;
}

const DocumentList: React.FC<DocumentListProps> = ({
  documents,
  loading,
  onDocumentSelect,
  onDocumentDelete,
}) => {
  const [deleteDialogOpen, setDeleteDialogOpen] = useState<boolean>(false);
  const [documentToDelete, setDocumentToDelete] = useState<Document | null>(null);

  const getFileIcon = (fileType: string) => {
    if (fileType.includes('pdf')) return <DescriptionIcon color="error" />;
    if (fileType.includes('image')) return <ImageIcon color="primary" />;
    if (fileType.includes('csv')) return <TableChartIcon color="secondary" />;
    if (fileType.includes('text')) return <TextFieldsIcon color="action" />;
    return <DescriptionIcon />;
  };

  const getFileTypeDisplay = (fileType: string): string => {
    const typeMap: Record<string, string> = {
      'application/pdf': 'PDF',
      'image/png': 'PNG',
      'image/jpeg': 'JPEG',
      'image/jpg': 'JPEG',
      'image/svg+xml': 'SVG',
      'text/csv': 'CSV',
      'text/plain': 'Text'
    };
    return typeMap[fileType] || fileType.split('/')[1]?.toUpperCase() || 'Unknown';
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const formatDate = (date: string | Date): string => {
    const dateObj = typeof date === 'string' ? new Date(date) : date;
    return dateObj.toLocaleDateString() + ' ' + dateObj.toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  const handleDeleteClick = (document: Document) => {
    setDocumentToDelete(document);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = () => {
    if (documentToDelete) {
      onDocumentDelete(documentToDelete.id);
      setDeleteDialogOpen(false);
      setDocumentToDelete(null);
    }
  };

  const handleDeleteCancel = () => {
    setDeleteDialogOpen(false);
    setDocumentToDelete(null);
  };

  if (loading && documents.length === 0) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight={200}>
        <CircularProgress />
      </Box>
    );
  }

  if (documents.length === 0) {
    return (
      <Box textAlign="center" py={4}>
        <Typography variant="h6" color="text.secondary" gutterBottom>
          No documents uploaded yet
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Upload your first document to get started
        </Typography>
      </Box>
    );
  }

  return (
    <>
      <Typography variant="h5" gutterBottom>
        Documents ({documents.length})
      </Typography>
      
      <Grid container spacing={3}>
        {documents.map((document) => (
          <Grid item xs={12} sm={6} md={4} lg={3} key={document.id}>
            <Card 
              sx={{ 
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                transition: 'all 0.3s ease',
                '&:hover': {
                  transform: 'translateY(-4px)',
                  boxShadow: 4
                }
              }}
            >
              <CardContent sx={{ flexGrow: 1 }}>
                <Box display="flex" alignItems="center" mb={2}>
                  {getFileIcon(document.fileType)}
                  <Typography 
                    variant="h6" 
                    component="div" 
                    sx={{ 
                      ml: 1,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                    title={document.originalName}
                  >
                    {document.originalName}
                  </Typography>
                </Box>
                
                <Box mb={2}>
                  <Chip 
                    label={getFileTypeDisplay(document.fileType)}
                    size="small"
                    color="primary"
                    variant="outlined"
                  />
                </Box>
                
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  Size: {formatFileSize(document.fileSize)}
                </Typography>
                
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  Uploaded: {formatDate(document.uploadedAt)}
                </Typography>
                
                <Chip 
                  label={document.status === 'completed' ? 'Ready for AI' : document.status === 'processing' ? 'Preparing AI...' : 'AI Unavailable'}
                  size="small"
                  color={document.status === 'completed' ? 'success' : document.status === 'processing' ? 'warning' : 'error'}
                  variant="outlined"
                  sx={{ mt: 1 }}
                />
              </CardContent>
              
              <CardActions>
                <Button
                  size="small"
                  startIcon={<VisibilityIcon />}
                  onClick={() => onDocumentSelect(document.id)}
                  disabled={loading}
                >
                  View
                </Button>
                <IconButton
                  size="small"
                  color="error"
                  onClick={() => handleDeleteClick(document)}
                  disabled={loading}
                  sx={{ ml: 'auto' }}
                >
                  <DeleteIcon />
                </IconButton>
              </CardActions>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteDialogOpen}
        onClose={handleDeleteCancel}
      >
        <DialogTitle>
          Delete Document
        </DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete "{documentToDelete?.originalName}"?
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleDeleteCancel}>Cancel</Button>
          <Button 
            onClick={handleDeleteConfirm} 
            color="error" 
            variant="contained"
            disabled={loading}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default DocumentList;
