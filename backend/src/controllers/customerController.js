import { createAudited, updateAudited } from '../services/auditService.js';
import Customer from '../models/Customer.js';
import SalesBill from '../models/SalesBill.js';
import { getCache, setCache, deleteCache } from '../services/cacheService.js';

export const getCustomers = async (req, res, next) => {
  try {
    const { routeArea, search } = req.query;
    const cacheKey = `customers:${routeArea || 'all'}:${search || 'all'}`;
    const cached = await getCache(cacheKey);
    if (cached) return res.json({ success: true, fromCache: true, data: cached });

    const query = { isActive: true };
    if (routeArea) query.routeArea = routeArea;
    if (search) {
      if (typeof search !== 'string' || search.length > 120) {
        return res.status(400).json({ success: false, message: 'Keep store search within 120 characters.' });
      }
      const literalSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { storeName: { $regex: literalSearch, $options: 'i' } },
        { ownerName: { $regex: literalSearch, $options: 'i' } },
        { phone: { $regex: literalSearch, $options: 'i' } },
        { routeArea: { $regex: literalSearch, $options: 'i' } }
      ];
    }

    const customers = await Customer.find(query).sort({ storeName: 1 });
    await setCache(cacheKey, customers, 300);

    res.json({ success: true, data: customers });
  } catch (error) {
    next(error);
  }
};

export const getCustomerById = async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.params.id);
    if (!customer) return res.status(404).json({ success: false, message: 'Medical Store not found' });

    if (req.query.view === 'billing') {
      return res.json({ success: true, data: customer });
    }

    // Fetch recent unpaid bills
    const pendingBills = await SalesBill.find({
      customer: customer._id,
      paymentMode: 'credit',
      creditAmount: { $gt: 0 }
    }).select(req.user.workspaceRole === 'owner' ? '' : '-totalProfit -items.unitCostBox').sort({ invoiceDate: -1 }).limit(10);

    res.json({
      success: true,
      data: {
        ...customer.toObject(),
        availableCredit: Math.max(0, customer.creditLimit - (customer.currentBalance || 0)),
        isCreditExceeded: (customer.currentBalance || 0) >= customer.creditLimit,
        pendingBills
      }
    });
  } catch (error) {
    next(error);
  }
};

export const createCustomer = async (req, res, next) => {
  try {
    const {
      storeName,
      ownerName,
      phone,
      whatsapp,
      address,
      routeArea,
      drugLicenseNo,
      ntnCnic,
      creditLimit,
      creditDays,
      paymentTerms
    } = req.body;

    const storeNameValue = storeName?.toString().trim();
    const phoneValue = phone?.toString().trim();
    const addressValue = address?.toString().trim();
    const routeAreaValue = routeArea?.toString().trim();

    if (!storeNameValue || !phoneValue || !addressValue || !routeAreaValue) {
      return res.status(400).json({ success: false, message: 'Store name, phone, address, and route area are all required' });
    }

    const customer = await createAudited(Customer, {
      storeName: storeNameValue,
      ownerName: ownerName?.toString().trim() || '',
      phone: phoneValue,
      whatsapp: whatsapp?.toString().trim() || '',
      address: addressValue,
      routeArea: routeAreaValue,
      drugLicenseNo: drugLicenseNo?.toString().trim() || '',
      ntnCnic: ntnCnic?.toString().trim() || '',
      creditLimit: Number(creditLimit) || 50000,
      creditDays: Number(creditDays) || 15,
      paymentTerms: paymentTerms || 'credit'
    }, req.user._id, 'store');

    await deleteCache('customers:*');
    res.status(201).json({ success: true, data: customer });
  } catch (error) {
    next(error);
  }
};

export const updateCustomer = async (req, res, next) => {
  try {
    const fields = Object.fromEntries(Object.entries(req.body).filter(([key]) =>
      !['currentBalance', '_id'].includes(key) && !key.startsWith(String.fromCharCode(36)) && !key.includes('.')));
    const customer = await updateAudited(Customer, req.params.id, fields, req.user._id, 'store');
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });

    await deleteCache('customers:*');
    res.json({ success: true, data: customer });
  } catch (error) {
    next(error);
  }
};
