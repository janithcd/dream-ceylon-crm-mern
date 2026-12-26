const { readCatalogQuery, sendCatalogError } = require("../utils/catalogRequest");
const Destination = require(
    "../models/Destination"
);

const TourPackage = require(
    "../models/TourPackage"
);

const Vehicle = require(
    "../models/Vehicle"
);

const TOUR_TYPES = [
    "Multi-Day Tour",
    "Day Tour",
];

const PUBLIC_PACKAGE_FIELDS = [
    "title",
    "tourType",
    "durationDays",
    "durationHours",
    "category",
    "overview",
    "highlights",
    "destinations",
    "startLocation",
    "endLocation",
    "pickupAvailable",
    "pickupDetails",
    "startTime",
    "returnTime",
    "priceFrom",
    "currency",
    "pricingBasis",
    "minTravelers",
    "maxTravelers",
    "inclusions",
    "exclusions",
    "itinerary",
    "imageUrl",
    "isFeatured",
    "createdAt",
    "updatedAt",
].join(" ");

function applyTourTypeFilter(
    query,
    tourType
) {
    if (
        tourType ===
        "Multi-Day Tour"
    ) {
        query.$and = [
            ...(query.$and || []),

            {
                $or: [
                    {
                        tourType:
                            "Multi-Day Tour",
                    },
                    {
                        tourType: {
                            $exists: false,
                        },
                    },
                    {
                        tourType: null,
                    },
                ],
            },
        ];

        return;
    }

    if (
        tourType ===
        "Day Tour"
    ) {
        query.tourType =
            "Day Tour";
    }
}

const getPublicHomeData = async (
    req,
    res
) => {
    try {
        const [
            popularDestinations,
            featuredPackages,
            featuredDayTours,
            featuredVehicles,
        ] =
            await Promise.all([
                Destination.find({
                    status:
                        "Active",

                    isPopular:
                        true,
                })
                    .select(
                        "name province category shortDescription imageUrl bestFor isPopular"
                    )
                    .sort({
                        createdAt:
                            -1,
                    })
                    .limit(6),

                TourPackage.find({
                    status:
                        "Active",

                    isFeatured:
                        true,

                    $or: [
                        {
                            tourType:
                                "Multi-Day Tour",
                        },
                        {
                            tourType: {
                                $exists:
                                    false,
                            },
                        },
                        {
                            tourType:
                                null,
                        },
                    ],
                })
                    .select(
                        PUBLIC_PACKAGE_FIELDS
                    )
                    .populate(
                        "destinations",
                        "name province category imageUrl shortDescription"
                    )
                    .sort({
                        createdAt:
                            -1,
                    })
                    .limit(6),

                TourPackage.find({
                    status:
                        "Active",

                    isFeatured:
                        true,

                    tourType:
                        "Day Tour",
                })
                    .select(
                        PUBLIC_PACKAGE_FIELDS
                    )
                    .populate(
                        "destinations",
                        "name province category imageUrl shortDescription"
                    )
                    .sort({
                        createdAt:
                            -1,
                    })
                    .limit(6),

                Vehicle.find({
                    status:
                        "Active",

                    isFeatured:
                        true,
                })
                    .select(
                        "name type capacity pricePerDay currency imageUrl description features isFeatured"
                    )
                    .sort({
                        pricePerDay:
                            1,
                    })
                    .limit(6),
            ]);

        res.status(200).json({
            popularDestinations,
            featuredPackages,
            featuredDayTours,
            featuredVehicles,
        });
    } catch (error) {
        return sendCatalogError(res, error, "Failed to fetch public homepage data");
    }
};

const getPublicDestinations = async (
    req,
    res
) => {
    try {
        const {
            keyword,
            category,
            isPopular,
            page = 1,
            limit = 12,
        } = readCatalogQuery(req.query, 12);

        const query = {
            status: "Active",
        };

        if (keyword) {
            query.$or = [
                {
                    name: {
                        $regex:
                        keyword,

                        $options:
                            "i",
                    },
                },
                {
                    province: {
                        $regex:
                        keyword,

                        $options:
                            "i",
                    },
                },
                {
                    category: {
                        $regex:
                        keyword,

                        $options:
                            "i",
                    },
                },
                {
                    shortDescription: {
                        $regex:
                        keyword,

                        $options:
                            "i",
                    },
                },
            ];
        }

        if (category) {
            query.category =
                category;
        }

        if (
            isPopular !== undefined
        ) {
            query.isPopular =
                isPopular === "true";
        }

        const currentPage =
            Math.max(
                Number(page) || 1,
                1
            );

        const pageLimit =
            Math.min(
                Math.max(
                    Number(limit) ||
                    12,
                    1
                ),
                100
            );

        const skip =
            (
                currentPage -
                1
            ) *
            pageLimit;

        const totalDestinations =
            await Destination.countDocuments(
                query
            );

        const destinations =
            await Destination
                .find(query)
                .select(
                    "name province category shortDescription description imageUrl bestFor isPopular"
                )
                .sort({
                    createdAt:
                        -1,
                })
                .skip(skip)
                .limit(
                    pageLimit
                );

        res.status(200).json({
            destinations,
            currentPage,

            totalPages:
                Math.ceil(
                    totalDestinations /
                    pageLimit
                ),

            totalDestinations,
        });
    } catch (error) {
        return sendCatalogError(res, error, "Failed to fetch public destinations");
    }
};

const getPublicDestinationById =
    async (
        req,
        res
    ) => {
        try {
            const destination =
                await Destination
                    .findOne({
                        _id:
                        req.params.id,

                        status:
                            "Active",
                    })
                    .select(
                        "name province category shortDescription description imageUrl bestFor isPopular"
                    );

            if (!destination) {
                return res
                    .status(404)
                    .json({
                        message:
                            "Destination not found",
                    });
            }

            res.status(200).json(
                destination
            );
        } catch (error) {
            return sendCatalogError(res, error, "Failed to fetch public destination");
        }
    };

const getPublicPackages = async (
    req,
    res
) => {
    try {
        const {
            keyword,
            tourType,
            category,
            isFeatured,
            page = 1,
            limit = 12,
        } = readCatalogQuery(req.query, 12);

        if (
            tourType &&
            !TOUR_TYPES.includes(
                tourType
            )
        ) {
            return res
                .status(400)
                .json({
                    message:
                        "Invalid tour type",
                });
        }

        const query = {
            status: "Active",
        };

        if (keyword) {
            query.$or = [
                {
                    title: {
                        $regex:
                        keyword,

                        $options:
                            "i",
                    },
                },
                {
                    category: {
                        $regex:
                        keyword,

                        $options:
                            "i",
                    },
                },
                {
                    overview: {
                        $regex:
                        keyword,

                        $options:
                            "i",
                    },
                },
                {
                    startLocation: {
                        $regex:
                        keyword,

                        $options:
                            "i",
                    },
                },
            ];
        }

        applyTourTypeFilter(
            query,
            tourType
        );

        if (category) {
            query.category =
                category;
        }

        if (
            isFeatured !== undefined
        ) {
            query.isFeatured =
                isFeatured === "true";
        }

        const currentPage =
            Math.max(
                Number(page) || 1,
                1
            );

        const pageLimit =
            Math.min(
                Math.max(
                    Number(limit) ||
                    12,
                    1
                ),
                100
            );

        const skip =
            (
                currentPage -
                1
            ) *
            pageLimit;

        const totalPackages =
            await TourPackage.countDocuments(
                query
            );

        const packages =
            await TourPackage
                .find(query)
                .select(
                    PUBLIC_PACKAGE_FIELDS
                )
                .populate(
                    "destinations",
                    "name province category imageUrl shortDescription"
                )
                .sort({
                    createdAt:
                        -1,
                })
                .skip(skip)
                .limit(
                    pageLimit
                );

        res.status(200).json({
            packages,
            currentPage,

            totalPages:
                Math.ceil(
                    totalPackages /
                    pageLimit
                ),

            totalPackages,
        });
    } catch (error) {
        return sendCatalogError(res, error, "Failed to fetch public packages");
    }
};

const getPublicPackageById =
    async (
        req,
        res
    ) => {
        try {
            const tourPackage =
                await TourPackage
                    .findOne({
                        _id:
                        req.params.id,

                        status:
                            "Active",
                    })
                    .select(
                        PUBLIC_PACKAGE_FIELDS
                    )
                    .populate(
                        "destinations",
                        "name province category imageUrl shortDescription"
                    );

            if (!tourPackage) {
                return res
                    .status(404)
                    .json({
                        message:
                            "Package not found",
                    });
            }

            res.status(200).json(
                tourPackage
            );
        } catch (error) {
            return sendCatalogError(res, error, "Failed to fetch public package");
        }
    };

const getPublicVehicles = async (
    req,
    res
) => {
    try {
        const {
            type,
            isFeatured,
            page = 1,
            limit = 12,
        } = readCatalogQuery(req.query, 12);

        const query = {
            status: "Active",
        };

        if (type) {
            query.type = type;
        }

        if (
            isFeatured !== undefined
        ) {
            query.isFeatured =
                isFeatured === "true";
        }

        const currentPage =
            Math.max(
                Number(page) || 1,
                1
            );

        const pageLimit =
            Math.min(
                Math.max(
                    Number(limit) ||
                    12,
                    1
                ),
                100
            );

        const skip =
            (
                currentPage -
                1
            ) *
            pageLimit;

        const totalVehicles =
            await Vehicle.countDocuments(
                query
            );

        const vehicles =
            await Vehicle
                .find(query)
                .select(
                    "name type capacity pricePerDay currency imageUrl description features isFeatured"
                )
                .sort({
                    pricePerDay:
                        1,
                })
                .skip(skip)
                .limit(
                    pageLimit
                );

        res.status(200).json({
            vehicles,
            currentPage,

            totalPages:
                Math.ceil(
                    totalVehicles /
                    pageLimit
                ),

            totalVehicles,
        });
    } catch (error) {
        return sendCatalogError(res, error, "Failed to fetch public vehicles");
    }
};

module.exports = {
    getPublicHomeData,
    getPublicDestinations,
    getPublicDestinationById,
    getPublicPackages,
    getPublicPackageById,
    getPublicVehicles,
};