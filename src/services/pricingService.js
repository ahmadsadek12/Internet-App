/**
 * Pricing Service - Business logic for quote calculations
 */

/**
 * Calculate renewal quote with rounding rules
 * Rules:
 * - if extraDays <= 10: keep months + charge days
 * - if extraDays >= 11: round up to next month
 */
function calculateRenewalQuote(startDate, endDate, bundle) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  
  // Calculate months and days
  let months = 0;
  let extraDays = 0;
  
  // Get year and month differences
  const yearDiff = end.getFullYear() - start.getFullYear();
  const monthDiff = end.getMonth() - start.getMonth();
  months = yearDiff * 12 + monthDiff;
  
  // Calculate extra days
  const endDay = end.getDate();
  const startDay = start.getDate();
  
  if (endDay >= startDay) {
    extraDays = endDay - startDay;
  } else {
    // Need to borrow from previous month
    const lastDayOfPrevMonth = new Date(end.getFullYear(), end.getMonth(), 0).getDate();
    extraDays = (lastDayOfPrevMonth - startDay) + endDay;
  }
  
  // Apply rounding rule
  if (extraDays >= 11) {
    months += 1;
    extraDays = 0;
  }
  
  // Calculate amount
  const monthlyPrice = parseFloat(bundle.monthly_price || bundle.monthlyPrice || 0);
  const dailyPrice = parseFloat(bundle.daily_price || bundle.daily_addition_price || 0);
  
  const amount = (months * monthlyPrice) + (extraDays * dailyPrice);
  
  return {
    months,
    extraDays,
    amount: parseFloat(amount.toFixed(2))
  };
}

/**
 * Calculate add-days quote
 * Validates 1-10 days only
 */
function calculateAddDaysQuote(days, bundle) {
  if (days < 1 || days > 10) {
    throw new Error('Days must be between 1 and 10');
  }
  
  const dailyPrice = parseFloat(bundle.daily_price || bundle.daily_addition_price || 0);
  const amount = days * dailyPrice;
  
  return {
    days,
    amount: parseFloat(amount.toFixed(2))
  };
}

/**
 * Calculate bundle change charge
 * charge = max(current_price - new_price, 0)
 * If new is higher: charge = 0
 */
function calculateBundleChangeCharge(currentBundle, newBundle) {
  const currentPrice = parseFloat(currentBundle.monthly_price || currentBundle.monthlyPrice || 0);
  const newPrice = parseFloat(newBundle.monthly_price || newBundle.monthlyPrice || 0);
  
  const charge = Math.max(currentPrice - newPrice, 0);
  
  return {
    currentPrice,
    newPrice,
    charge: parseFloat(charge.toFixed(2))
  };
}

module.exports = {
  calculateRenewalQuote,
  calculateAddDaysQuote,
  calculateBundleChangeCharge
};

