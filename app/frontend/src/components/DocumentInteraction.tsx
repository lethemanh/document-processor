import React, { useState } from 'react';
import {
  Box,
  Tabs,
  Tab,
  TextField,
  Button,
  Typography,
  Paper,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Chip,
  Alert,
  Card,
  CardContent,
  Collapse
} from '@mui/material';
import {
  Close as CloseIcon,
  Search as SearchIcon,
  QuestionAnswer as QuestionAnswerIcon,
  TableChart as TableChartIcon,
  Send as SendIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon
} from '@mui/icons-material';

import { documentService } from '../services/documentService';
import { Document, SearchResponse, SnackbarSeverity } from '../types';

interface DocumentInteractionProps {
  document: Document;
  onClose: () => void;
  onShowSnackbar: (message: string, severity?: SnackbarSeverity) => void;
}

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

interface QAHistoryItem {
  question: string;
  answer: string;
  confidence: number;
  sources: string[];
}

const TabPanel: React.FC<TabPanelProps> = ({ children, value, index, ...other }) => {
  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`document-tabpanel-${index}`}
      aria-labelledby={`document-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
};

const DocumentInteraction: React.FC<DocumentInteractionProps> = ({
  document,
  onClose,
  onShowSnackbar
}) => {
  const [tabValue, setTabValue] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SearchResponse | null>(null);
  const [question, setQuestion] = useState<string>('');
  const [qaHistory, setQaHistory] = useState<QAHistoryItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [expandedResults, setExpandedResults] = useState<Set<number>>(new Set());

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;

    try {
      setLoading(true);
      const results = await documentService.searchDocuments(searchQuery);
      setSearchResults(results);
    } catch (error) {
      onShowSnackbar('Search failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleAskQuestion = async () => {
    if (!question.trim()) return;

    try {
      setLoading(true);
      const result = await documentService.askQuestion(question, [document.id]);
      
      setQaHistory(prev => [{
        question,
        answer: result.answer,
        confidence: result.confidence,
        sources: result.sources || []
      }, ...prev]);
      
      setQuestion('');
    } catch (error) {
      onShowSnackbar('Question failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const toggleResultExpansion = (index: number) => {
    setExpandedResults(prev => {
      const newSet = new Set(prev);
      if (newSet.has(index)) {
        newSet.delete(index);
      } else {
        newSet.add(index);
      }
      return newSet;
    });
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

  const renderTableData = () => {
    if (!document.extractedData.tables || document.extractedData.tables.length === 0) {
      return (
        <Typography color="text.secondary">
          No table data available for this document.
        </Typography>
      );
    }

    const table = document.extractedData.tables[0];
    const maxRows = 10;

    return (
      <TableContainer component={Paper} sx={{ maxHeight: 400 }}>
        <Table stickyHeader>
          <TableHead>
            <TableRow>
              {table.headers?.map((header: string, index: number) => (
                <TableCell key={index} sx={{ fontWeight: 'bold' }}>
                  {header}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {table.data?.slice(0, maxRows).map((row: any, rowIndex: number) => (
              <TableRow key={rowIndex}>
                {table.headers?.map((header: string, cellIndex: number) => (
                  <TableCell key={cellIndex}>
                    {row[header] || ''}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {table.data && table.data.length > maxRows && (
          <Box p={2}>
            <Typography variant="caption" color="text.secondary">
              Showing first {maxRows} rows of {table.data.length} total rows
            </Typography>
          </Box>
        )}
      </TableContainer>
    );
  };

  return (
    <Paper sx={{ width: '100%', mt: 2 }}>
      <Box sx={{ borderBottom: 1, borderColor: 'divider', p: 2, display: 'flex', alignItems: 'center' }}>
        <Typography variant="h6" sx={{ flexGrow: 1 }}>
          {document.originalName}
        </Typography>
        <IconButton onClick={onClose} size="small">
          <CloseIcon />
        </IconButton>
      </Box>

      <Tabs value={tabValue} onChange={handleTabChange}>
        <Tab icon={<TableChartIcon />} label="Data View" />
        <Tab icon={<SearchIcon />} label="Search" />
        <Tab icon={<QuestionAnswerIcon />} label="Q&A" />
      </Tabs>

      <TabPanel value={tabValue} index={0}>
        <Typography variant="h6" gutterBottom>
          Document Data
        </Typography>
        
        <Box sx={{ mb: 3 }}>
          <Alert severity="info">
            <Typography variant="body2">
              <strong>File:</strong> {document.originalName}<br />
              <strong>Type:</strong> {getFileTypeDisplay(document.fileType)}<br />
              <strong>Size:</strong> {(document.fileSize / 1024).toFixed(1)} KB<br />
              <strong>Text Length:</strong> {document.extractedData.text.length} characters
            </Typography>
          </Alert>
        </Box>

        {document.fileType === 'text/csv' ? (
          renderTableData()
        ) : (
          <Paper sx={{ p: 2, maxHeight: 400, overflow: 'auto' }}>
            <Typography variant="subtitle2" gutterBottom>
              Extracted Text Content:
            </Typography>
            <Typography variant="body2" component="pre" sx={{ whiteSpace: 'pre-wrap' }}>
              {document.extractedData.text}
            </Typography>
          </Paper>
        )}
      </TabPanel>

      <TabPanel value={tabValue} index={1}>
        <Box sx={{ mb: 3 }}>
          <TextField
            fullWidth
            label="Search in documents"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
            InputProps={{
              endAdornment: (
                <Button
                  onClick={handleSearch}
                  disabled={loading || !searchQuery.trim()}
                  startIcon={loading ? <CircularProgress size={20} /> : <SearchIcon />}
                >
                  Search
                </Button>
              )
            }}
          />
        </Box>

        {searchResults && (
          <Box>
            <Typography variant="h6" gutterBottom>
              Search Results ({searchResults.totalResults})
            </Typography>
            {searchResults.results.map((result, index) => {
              const isExpanded = expandedResults.has(index);
              const previewText = result.text.length > 200 ? result.text.substring(0, 200) + '...' : result.text;
              
              return (
                <Card key={index} sx={{ mb: 2 }}>
                  <CardContent>
                    <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                      <Typography variant="subtitle1">
{result.metadata.originalName || result.metadata.filename}
                      </Typography>
                      <Box display="flex" alignItems="center" gap={1}>
                        <Chip 
                          label={`${(result.score * 100).toFixed(1)}% match`}
                          color="primary"
                          size="small"
                        />
                        <IconButton 
                          onClick={() => toggleResultExpansion(index)}
                          size="small"
                        >
                          {isExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                        </IconButton>
                      </Box>
                    </Box>
                    
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                      Chunk {result.metadata.chunkIndex + 1} of {result.metadata.totalChunks}
                    </Typography>
                    
                    <Typography variant="body2" color="text.secondary">
                      {isExpanded ? result.text : previewText}
                    </Typography>
                    
                    <Collapse in={isExpanded}>
                      <Box sx={{ mt: 2, p: 2, bgcolor: 'grey.50', borderRadius: 1 }}>
                        <Typography variant="caption" color="text.secondary">
                          <strong>File Type:</strong> {result.metadata.fileType}<br />
                          <strong>Uploaded:</strong> {new Date(result.metadata.uploadedAt).toLocaleDateString()}
                        </Typography>
                      </Box>
                    </Collapse>
                  </CardContent>
                </Card>
              );
            })}
          </Box>
        )}
      </TabPanel>

      <TabPanel value={tabValue} index={2}>
        <Box sx={{ mb: 3 }}>
          <TextField
            fullWidth
            multiline
            rows={3}
            label="Ask a question about this document"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="What is this document about? What are the key points?"
          />
          <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end' }}>
            <Button
              onClick={handleAskQuestion}
              disabled={loading || !question.trim()}
              startIcon={loading ? <CircularProgress size={20} /> : <SendIcon />}
              variant="contained"
            >
              Ask Question
            </Button>
          </Box>
        </Box>

        {qaHistory.length > 0 && (
          <Box>
            <Typography variant="h6" gutterBottom>
              Q&A History
            </Typography>
            {qaHistory.map((item, index) => (
              <Card key={index} sx={{ mb: 2 }}>
                <CardContent>
                  <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 'bold' }}>
                    Q: {item.question}
                  </Typography>
                  <Typography variant="body1" sx={{ mb: 2 }}>
                    A: {item.answer}
                  </Typography>
                  <Box display="flex" gap={1} flexWrap="wrap">
                    <Chip 
                      label={`Confidence: ${(item.confidence * 100).toFixed(1)}%`}
                      color="info"
                      size="small"
                    />
                    {item.sources.map((source, sourceIndex) => (
                      <Chip 
                        key={sourceIndex}
                        label={source}
                        variant="outlined"
                        size="small"
                      />
                    ))}
                  </Box>
                </CardContent>
              </Card>
            ))}
          </Box>
        )}
      </TabPanel>
    </Paper>
  );
};

export default DocumentInteraction;
