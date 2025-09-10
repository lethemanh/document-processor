import React, { useState, useEffect, useCallback } from 'react';
import {
  Container,
  AppBar,
  Toolbar,
  Typography,
  Box,
  Alert,
  Snackbar
} from '@mui/material';
import { Description as DescriptionIcon } from '@mui/icons-material';

import DocumentUpload from './components/DocumentUpload';
import DocumentList from './components/DocumentList';
import DocumentInteraction from './components/DocumentInteraction';
import { documentService } from './services/documentService';
import { Document, SnackbarSeverity } from './types';

interface SnackbarState {
  open: boolean;
  message: string;
  severity: SnackbarSeverity;
}

const App: React.FC = () => {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [snackbar, setSnackbar] = useState<SnackbarState>({ 
    open: false, 
    message: '', 
    severity: 'success' 
  });

  const showSnackbar = useCallback((message: string, severity: SnackbarSeverity = 'success') => {
    setSnackbar({ open: true, message, severity });
  }, []);

  const loadDocuments = useCallback(async () => {
    try {
      setLoading(true);
      const docs = await documentService.getDocuments();
      setDocuments(docs);
    } catch (error) {
      showSnackbar('Error loading documents', 'error');
    } finally {
      setLoading(false);
    }
  }, [showSnackbar]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleDocumentUploaded = () => {
    loadDocuments();
    showSnackbar('Document uploaded successfully', 'success');
  };

  const handleDocumentSelect = async (documentId: string) => {
    try {
      setLoading(true);
      const document = await documentService.getDocument(documentId);
      setSelectedDocument(document);
    } catch (error) {
      showSnackbar('Error loading document details', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDocumentDelete = async (documentId: string) => {
    try {
      setLoading(true);
      await documentService.deleteDocument(documentId);
      
      setDocuments(prev => prev.filter(doc => doc.id !== documentId));
      
      if (selectedDocument && selectedDocument.id === documentId) {
        setSelectedDocument(null);
      }
      
      showSnackbar('Document deleted successfully', 'success');
    } catch (error) {
      showSnackbar('Error deleting document', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCloseSnackbar = () => {
    setSnackbar({ ...snackbar, open: false });
  };

  const handleCloseInteraction = () => {
    setSelectedDocument(null);
  };

  return (
    <Box sx={{ flexGrow: 1 }}>
      <AppBar position="static" sx={{ mb: 3 }}>
        <Toolbar>
          <DescriptionIcon sx={{ mr: 2 }} />
          <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
            Document Processor
          </Typography>
        </Toolbar>
      </AppBar>

      <Container maxWidth="xl">
        <Box sx={{ mb: 4 }}>
          <DocumentUpload 
            onDocumentUploaded={handleDocumentUploaded}
            onShowSnackbar={showSnackbar}
            loading={loading}
          />
        </Box>

        <Box sx={{ mb: 4 }}>
          <DocumentList
            documents={documents}
            loading={loading}
            onDocumentSelect={handleDocumentSelect}
            onDocumentDelete={handleDocumentDelete}
          />
        </Box>

        {selectedDocument && (
          <Box sx={{ mb: 4 }}>
            <DocumentInteraction
              document={selectedDocument}
              onClose={handleCloseInteraction}
              onShowSnackbar={showSnackbar}
            />
          </Box>
        )}

        <Snackbar
          open={snackbar.open}
          autoHideDuration={6000}
          onClose={handleCloseSnackbar}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        >
          <Alert 
            onClose={handleCloseSnackbar} 
            severity={snackbar.severity}
            sx={{ width: '100%' }}
          >
            {snackbar.message}
          </Alert>
        </Snackbar>
      </Container>
    </Box>
  );
};

export default App;
