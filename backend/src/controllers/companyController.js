import Company from '../models/Company.js';
import { getCache, setCache, deleteCache } from '../services/cacheService.js';

export const getCompanies = async (req, res, next) => {
  try {
    const cacheKey = 'companies:all';
    const cached = await getCache(cacheKey);
    if (cached) return res.json({ success: true, fromCache: true, data: cached });

    const companies = await Company.find({ isActive: true }).sort({ name: 1 });
    await setCache(cacheKey, companies, 300);

    res.json({ success: true, data: companies });
  } catch (error) {
    next(error);
  }
};

export const getCompanyById = async (req, res, next) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ success: false, message: 'Company not found' });
    res.json({ success: true, data: company });
  } catch (error) {
    next(error);
  }
};

export const createCompany = async (req, res, next) => {
  try {
    const { name, code, contactPerson, phone, email, address, ntnCnic, paymentTerms, paymentTermsDays } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Company name is required' });
    }

    const trimmedName = String(name).trim();
    const exists = await Company.findOne({ name: trimmedName });
    if (exists) {
      return res.status(400).json({ success: false, message: 'Company with this name already exists' });
    }

    const company = await Company.create({
      name: trimmedName,
      code: code ? code.toUpperCase() : trimmedName.substring(0, 4).toUpperCase(),
      contactPerson,
      phone,
      email,
      address,
      ntnCnic: ntnCnic?.toString().trim() || '',
      paymentTerms: paymentTerms || 'credit',
      paymentTermsDays: Number(paymentTermsDays) || 30
    });

    await deleteCache('companies:*');
    res.status(201).json({ success: true, data: company });
  } catch (error) {
    next(error);
  }
};

export const updateCompany = async (req, res, next) => {
  try {
    const company = await Company.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!company) return res.status(404).json({ success: false, message: 'Company not found' });

    await deleteCache('companies:*');
    res.json({ success: true, data: company });
  } catch (error) {
    next(error);
  }
};
