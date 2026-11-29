exports.contributionPage = function contributionPage(records = [], summary = {module:'contributions',from:'2026-11-01',to:'2026-11-30',totals:[],trend:[],breakdown:[]}, query = {}) {
 const dates=records.map(r=>r.contributionDate).sort();
 return {query:{page:1,search:'',typeFilter:'all',paymentFilter:'all',from:summary.from,to:summary.to,sort:'newest',...query},branchId:'all',records,total:records.length,page:1,summary,dateBounds:{from:dates[0]??null,to:dates.at(-1)??null}};
};
