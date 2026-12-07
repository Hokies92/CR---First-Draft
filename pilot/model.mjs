export const sample={revenue:426.96,priorRevenue:340.38,spend:169.19,costOfRevenue:109.38,otherOperatingExpense:146.10,incrementalCostRate:0.25};
export function calculate(x,target,mode){
 for(const k of Object.keys(sample)) if(typeof x[k]!=='number'||!Number.isFinite(x[k])||x[k]<0) throw Error('Enter valid nonnegative financial inputs.');
 if(x.spend<=0) throw Error('Current sales and marketing expense must be positive.');
 if(x.incrementalCostRate>1) throw Error('Incremental cost rate must be between 0 and 100%.');
 if(!Number.isFinite(target)||target<0||target>2) throw Error('Target must be between 0 and 2.');
 if(!['revenue','cost'].includes(mode)) throw Error('Unknown scenario.');
 const growth=x.revenue-x.priorRevenue, current=growth/x.spend;
 if(mode==='cost'&&(target===0||growth<=0)) throw Error('Cost scenario requires positive growth and target.');
 const newGrowth=mode==='revenue'?target*x.spend:growth;
 const newSpend=mode==='cost'?growth/target:x.spend;
 const deltaRevenue=newGrowth-growth, savings=x.spend-newSpend;
 const newRevenue=x.revenue+deltaRevenue;
 const newCost=x.costOfRevenue+deltaRevenue*x.incrementalCostRate;
 if(newRevenue<0||newCost<0) throw Error('Scenario implies negative revenue or delivery cost; revise assumptions.');
 const currentContribution=x.revenue-x.costOfRevenue-x.spend-x.otherOperatingExpense;
 const projectedContribution=newRevenue-newCost-newSpend-x.otherOperatingExpense;
 const result={growth,current,newGrowth,newSpend,deltaRevenue,savings,newRevenue,newCost,currentContribution,projectedContribution,contributionChange:projectedContribution-currentContribution};
 if(Object.values(result).some(v=>!Number.isFinite(v))) throw Error('Scenario exceeds numeric limits.');
 return result;
}
