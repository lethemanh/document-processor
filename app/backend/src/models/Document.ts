import mongoose, { Schema, Document as MongoDocument } from 'mongoose';

export interface ExtractedData {
  text: string;
  metadata: Record<string, any>;
}

export interface IDocument extends MongoDocument {
  id: string;
  originalName: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  fileType: string;
  uploadedAt: Date;
  status: 'processing' | 'completed' | 'failed';
  extractedData: ExtractedData;
  vectorId?: string;
  createdAt: Date;
  updatedAt: Date;
}

// MongoDB schema for documents
const DocumentSchema = new Schema({
  originalName: {
    type: String,
    required: true,
    trim: true
  },
  fileName: {
    type: String,
    required: true,
    unique: true
  },
  filePath: {
    type: String,
    required: true
  },
  fileSize: {
    type: Number,
    required: true,
    min: 0
  },
  fileType: {
    type: String,
    required: true,
    enum: [
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/svg+xml',
      'text/plain',
      'text/csv',
      'application/vnd.ms-excel'
    ]
  },
  uploadedAt: {
    type: Date,
    default: Date.now
  },
  status: {
    type: String,
    enum: ['processing', 'completed', 'failed'],
    default: 'processing'
  },
  extractedData: {
    type: {
      text: {
        type: String,
        default: ''
      },
      metadata: {
        type: Schema.Types.Mixed,
        default: {}
      }
    },
    default: {
      text: '',
      metadata: {}
    }
  },
  vectorId: {
    type: String
  }
}, {
  timestamps: true,
  toJSON: {
    transform: function(_doc: any, ret: any) {
      ret.id = ret._id?.toString() || '';
      delete ret._id;
      delete ret.__v;
      return ret;
    }
  }
});

DocumentSchema.index({ originalName: 1 });
DocumentSchema.index({ fileType: 1 });
DocumentSchema.index({ status: 1 });
DocumentSchema.index({ uploadedAt: -1 });
DocumentSchema.index({ vectorId: 1 }, { sparse: true });

export const DocumentModel = mongoose.model<IDocument>('Document', DocumentSchema);

// Service class for document operations
export class DocumentService {
  
  static async create(documentData: Partial<IDocument>): Promise<IDocument> {
    try {
      const document = new DocumentModel(documentData);
      return await document.save();
    } catch (error) {
      console.error('Error creating document:', error);
      throw error;
    }
  }

  static async findById(id: string): Promise<IDocument | null> {
    try {
      return await DocumentModel.findById(id);
    } catch (error) {
      console.error('Error finding document by ID:', error);
      throw error;
    }
  }

  static async findByVectorId(id: string): Promise<IDocument | null> {
    try {
      return await DocumentModel.findOne({ vectorId: id });
    } catch (error) {
      console.error('Error finding document by ID:', error);
      throw error;
    }
  }

  static async findAll(): Promise<IDocument[]> {
    try {
      return await DocumentModel.find().sort({ uploadedAt: -1 });
    } catch (error) {
      console.error('Error finding all documents:', error);
      throw error;
    }
  }

  static async update(id: string, updateData: Partial<IDocument>): Promise<IDocument | null> {
    try {
      return await DocumentModel.findByIdAndUpdate(
        id, 
        updateData as any, 
        { new: true, runValidators: true }
      );
    } catch (error) {
      console.error('Error updating document:', error);
      throw error;
    }
  }

  static async delete(id: string): Promise<boolean> {
    try {
      const result = await DocumentModel.findByIdAndDelete(id);
      return result !== null;
    } catch (error) {
      console.error('Error deleting document:', error);
      throw error;
    }
  }

}

export default DocumentService;
