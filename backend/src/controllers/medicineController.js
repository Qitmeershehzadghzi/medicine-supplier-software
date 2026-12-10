import { createAudited, updateAudited } from '../services/auditService.js';
import Medicine from '../models/Medicine.js';
import BatchStock from '../models/BatchStock.js';
import { getCache, setCache, deleteCache } from '../services/cacheService.js';
import { getActiveBatchesWithExpiryInfo } from '../services/fefoEngine.js';

export const getMedicines = async (req, res, next) => {
  try {
    const { search, category, companyId, view } = req.query;
    const archived = view === 'archived';
    if (archived && req.user.workspaceRole !== 'owner') {
      return res.status(403).json({ success: false, message: 'Only the owner can view archived medicines.' });
    }
    const liveRegister = view === 'active' || archived;
    const cacheKey = `medicines:${search || 'all'}:${category || 'all'}:${companyId || 'all'}`;
    const cached = liveRegister ? null : await getCache(cacheKey);
    if (cached) return res.json({ success: true, fromCache: true, data: cached });

    const query = { isActive: !archived };
    if (category) query.category = category;
    if (companyId) query.company = companyId;

    if (search) {
      if (typeof search !== 'string' || search.length > 120) {
        return res.status(400).json({ success: false, message: 'Keep medicine search within 120 characters.' });
      }
      const literalSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { brandName: { $regex: literalSearch, $options: 'i' } },
        { genericFormula: { $regex: literalSearch, $options: 'i' } },
        { strength: { $regex: literalSearch, $options: 'i' } }
      ];
    }

    const medicines = await Medicine.find(query)
      .populate('company', 'name code phone')
      .sort({ brandName: 1 });

    // Attach current sellable stock (excludes expired & damaged/quarantined batches)
    const enrichedMedicines = await Promise.all(
      medicines.map(async (med) => {
        const batches = await BatchStock.find({
          medicine: med._id,
          totalBoxesAvailable: { $gt: 0 },
          isDamaged: false,
          expiryDate: { $gt: new Date() }
        });
        const totalStockBoxes = batches.reduce((sum, b) => sum + b.totalBoxesAvailable, 0);
        return {
          ...med.toObject(),
          totalStockBoxes,
          activeBatchesCount: batches.length
        };
      })
    );

    if (!liveRegister) await setCache(cacheKey, enrichedMedicines, 120);
    res.json({ success: true, data: enrichedMedicines });
  } catch (error) {
    next(error);
  }
};

export const getMedicineById = async (req, res, next) => {
  try {
    const medicine = await Medicine.findById(req.params.id).populate('company');
    if (!medicine) return res.status(404).json({ success: false, message: 'Medicine not found' });

    const batches = await getActiveBatchesWithExpiryInfo(medicine._id);
    res.json({ success: true, data: { ...medicine.toObject(), batches } });
  } catch (error) {
    next(error);
  }
};

export const getMedicineStock = async (req, res, next) => {
  try {
    const medicine = await Medicine.findById(req.params.id).populate('company', 'name code');
    if (!medicine) return res.status(404).json({ success: false, message: 'Medicine not found' });
    const batches = await BatchStock.find({ medicine: medicine._id })
      .select('batchNumber expiryDate totalBoxesInward totalBoxesAvailable isDamaged')
      .sort({ expiryDate: 1, batchNumber: 1 }).lean();
    const now = Date.now();
    const stock = batches.reduce((totals, batch) => {
      const available = batch.totalBoxesAvailable ?? 0;
      totals.received += batch.totalBoxesInward ?? 0;
      totals.onHand += available;
      if (!batch.isDamaged && new Date(batch.expiryDate).getTime() > now) totals.sellable += available;
      return totals;
    }, { received: 0, onHand: 0, sellable: 0 });
    res.json({ success: true, data: { ...medicine.toObject(), stock, batches } });
  } catch (error) {
    next(error);
  }
};

export const getMedicineBatches = async (req, res, next) => {
  try {
    const batches = await getActiveBatchesWithExpiryInfo(req.params.id);
    res.json({ success: true, data: batches });
  } catch (error) {
    next(error);
  }
};

export const createMedicine = async (req, res, next) => {
  try {
    const {
      brandName,
      genericFormula,
      strength,
      category,
      company,
      packaging,
      pricing,
      reorderLevelBoxes,
      storageLocation
    } = req.body;

    const brandNameValue = brandName?.toString().trim();
    const genericFormulaValue = genericFormula?.toString().trim();

    if (!brandNameValue || !genericFormulaValue) {
      return res.status(400).json({ success: false, message: 'Brand name and generic formula are required' });
    }
    if (!company) {
      return res.status(400).json({ success: false, message: 'Company / manufacturer is required' });
    }

    const boxesPerCarton = Number(packaging?.boxesPerCarton);
    if (!boxesPerCarton || boxesPerCarton < 1 || !Number.isInteger(boxesPerCarton)) {
      return res.status(400).json({ success: false, message: 'Packaging must include boxes per carton (whole number >= 1)' });
    }

    const medicine = await createAudited(Medicine, {
      brandName: brandNameValue,
      genericFormula: genericFormulaValue,
      strength,
      category: category || 'Tablets',
      company,
      packaging: {
        boxesPerCarton,
        unitLabel: packaging?.unitLabel || 'Box'
      },
      pricing: {
        costPerBox: Number(pricing?.costPerBox) || 0,
        tpPerBox: Number(pricing?.tpPerBox) || 0,
        mrpPerBox: Number(pricing?.mrpPerBox) || 0,
        defaultTradeDiscount: Number(pricing?.defaultTradeDiscount) || 0
      },
      reorderLevelBoxes: reorderLevelBoxes == null || reorderLevelBoxes === '' ? 20 : Number(reorderLevelBoxes),
      storageLocation: storageLocation || 'Rack A-1'
    }, req.user._id, 'medicine');

    await deleteCache('medicines:*');
    res.status(201).json({ success: true, data: medicine });
  } catch (error) {
    next(error);
  }
};

export const updateMedicine = async (req, res, next) => {
  try {
    const fields = Object.fromEntries(Object.entries(req.body).filter(([key]) =>
      !['currentBalance', '_id'].includes(key) && !key.startsWith(String.fromCharCode(36)) && !key.includes('.')));
    const medicine = await updateAudited(Medicine, req.params.id, fields, req.user._id, 'medicine');
    if (!medicine) return res.status(404).json({ success: false, message: 'Medicine not found' });

    await deleteCache('medicines:*');
    await deleteCache(`batches:${medicine._id}`);
    res.json({ success: true, data: medicine });
  } catch (error) {
    next(error);
  }
};
